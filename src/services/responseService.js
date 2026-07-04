const { pool } = require('../config/db');
const { hashNim, generateRespondentToken } = require('../utils/hash');
const { analyzeComment } = require('../utils/sentiment');
const { invalidateSummaryCache } = require('./summaryService');

/**
 * Cek status "sudah mengisi" berdasarkan hash NIM.
 * Dipakai mis. sebagai syarat melihat nilai/KRS, TANPA membuka
 * jawaban kuesioner mahasiswa tsb.
 */
async function sudahMengisi(nim, templateId) {
  const nimHash = hashNim(nim);
  const [rows] = await pool.query(
    `SELECT sudah_isi FROM submission_tracker
      WHERE nim_hash = :nimHash AND template_id = :templateId
      LIMIT 1`,
    { nimHash, templateId }
  );
  return rows.length > 0 && !!rows[0].sudah_isi;
}

/**
 * Submit jawaban kuesioner.
 *
 * Alur keamanan (UU PDP):
 *   1. NIM di-hash (SHA2) -> hanya dipakai untuk submission_tracker
 *      (menandai "sudah mengisi"), lalu NIM asli DIBUANG dari memori.
 *   2. Jawaban disimpan dengan `respondent_token` (UUID acak baru),
 *      TIDAK ADA kolom yang menghubungkan token ini ke nim_hash.
 *
 * Alur AI/Vector:
 *   3. Teks komentar diubah jadi vektor + label sentimen + kategori.
 *
 * Alur performance:
 *   4. Jika ini evaluasi dosen, tabel summary di-UPSERT secara
 *      inkremental (bukan re-aggregate semua baris), lalu cache
 *      hasil agregasi lama di-invalidate.
 *
 * Semua langkah dibungkus 1 transaksi agar konsisten (ACID) walau
 * terjadi ribuan submit paralel saat peak traffic.
 */
async function submitJawaban({ nim, templateId, dosenId, jawaban, komentarTeks }) {
  if (!nim) throw new Error('NIM wajib diisi untuk verifikasi kelayakan mengisi.');
  if (!jawaban || typeof jawaban !== 'object') {
    throw new Error('`jawaban` harus berupa objek JSON, contoh {"q1":5,"q2":4}.');
  }

  const nimHash = hashNim(nim);
  const respondentToken = generateRespondentToken();
  const { vector, sentimen, kategori } = await analyzeComment(komentarTeks);

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // 1) Cegah mahasiswa mengisi kuesioner yang sama dua kali
    const [existing] = await conn.query(
      `SELECT id FROM submission_tracker
        WHERE nim_hash = :nimHash AND template_id = :templateId
        FOR UPDATE`,
      { nimHash, templateId }
    );
    if (existing.length > 0) {
      const err = new Error('Kuesioner ini sudah pernah diisi oleh mahasiswa tersebut.');
      err.status = 409;
      throw err;
    }

    // 2) Catat status "sudah mengisi" (hanya hash NIM, tanpa jawaban)
    await conn.query(
      `INSERT INTO submission_tracker (nim_hash, template_id, sudah_isi)
       VALUES (:nimHash, :templateId, TRUE)`,
      { nimHash, templateId }
    );

    // 3) Simpan jawaban — TIDAK ADA nim/nimHash di baris ini
    const [respResult] = await conn.query(
      `INSERT INTO responses
         (template_id, dosen_id, respondent_token, jawaban,
          komentar_teks, komentar_vector, sentimen_label, sentimen_kategori)
       VALUES
         (:templateId, :dosenId, :respondentToken, :jawaban,
          :komentarTeks, :vector, :sentimen, :kategori)`,
      {
        templateId,
        dosenId: dosenId || null,
        respondentToken,
        jawaban: JSON.stringify(jawaban),
        komentarTeks: komentarTeks || null,
        vector: vector ? JSON.stringify(vector) : null,
        sentimen,
        kategori,
      }
    );

    // 4) Performance engineering: update summary INKREMENTAL, bukan
    //    hitung ulang AVG() dari semua baris responses.
    if (dosenId) {
      const skorTotal = Object.values(jawaban)
        .filter((v) => typeof v === 'number')
        .reduce((a, b) => a + b, 0);
      const jumlahPertanyaanNumerik = Object.values(jawaban)
        .filter((v) => typeof v === 'number').length;
      const rataPerResponden = jumlahPertanyaanNumerik
        ? skorTotal / jumlahPertanyaanNumerik
        : 0;

      const [tplRows] = await conn.query(
        `SELECT semester FROM questionnaire_templates WHERE id = :templateId`,
        { templateId }
      );
      const semester = tplRows[0]?.semester || 'unknown';

      await conn.query(
        `INSERT INTO dosen_rating_summary
           (dosen_id, template_id, semester, total_respons, total_skor)
         VALUES (:dosenId, :templateId, :semester, 1, :rataPerResponden)
         ON DUPLICATE KEY UPDATE
           total_respons = total_respons + 1,
           total_skor    = total_skor + VALUES(total_skor)`,
        { dosenId, templateId, semester, rataPerResponden }
      );
    }

    await conn.commit();

    // Invalidate cache di luar transaksi (cache layer terpisah dari DB)
    if (dosenId) invalidateSummaryCache(dosenId, templateId);

    return { id: respResult.insertId, respondentToken };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { sudahMengisi, submitJawaban };