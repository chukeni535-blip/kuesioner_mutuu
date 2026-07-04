const { pool } = require('../config/db');

/**
 * NoSQL JSON: template pertanyaan disimpan sebagai kolom JSON (`pertanyaan`)
 * berupa array. Admin prodi bisa menambah/mengubah/menghapus pertanyaan
 * tiap semester TANPA perlu ALTER TABLE — cukup update isi JSON-nya.
 *
 * Kuesioner jenis 'evaluasi_dosen' terikat ke dosen pembuatnya lewat
 * kolom `dosen_id` — supaya tiap dosen punya pertanyaan evaluasi
 * sendiri-sendiri (bukan satu daftar pertanyaan yang dipakai bersama
 * untuk menilai dosen manapun).
 */

async function buatTemplate({ kode_template, jenis, semester, judul, pertanyaan, dosen_id }) {
  if (!Array.isArray(pertanyaan) || pertanyaan.length === 0) {
    throw new Error('`pertanyaan` harus berupa array JSON dan tidak boleh kosong.');
  }
  const [result] = await pool.query(
    `INSERT INTO questionnaire_templates
       (kode_template, jenis, dosen_id, semester, judul, pertanyaan)
     VALUES (:kode_template, :jenis, :dosen_id, :semester, :judul, :pertanyaan)`,
    {
      kode_template,
      jenis,
      dosen_id: jenis === 'evaluasi_dosen' ? dosen_id : null,
      semester,
      judul,
      pertanyaan: JSON.stringify(pertanyaan),
    }
  );
  return { id: result.insertId, kode_template, jenis, semester, judul, pertanyaan };
}

async function perbaruiPertanyaan(templateId, pertanyaanBaru) {
  if (!Array.isArray(pertanyaanBaru) || pertanyaanBaru.length === 0) {
    throw new Error('`pertanyaan` harus berupa array JSON dan tidak boleh kosong.');
  }
  const [result] = await pool.query(
    `UPDATE questionnaire_templates
        SET pertanyaan = :pertanyaan
      WHERE id = :id`,
    { id: templateId, pertanyaan: JSON.stringify(pertanyaanBaru) }
  );
  if (result.affectedRows === 0) {
    const err = new Error('Template tidak ditemukan.');
    err.status = 404;
    throw err;
  }
  return getTemplateById(templateId);
}

async function getTemplateById(id) {
  const [rows] = await pool.query(
    `SELECT qt.id, qt.kode_template, qt.jenis, qt.semester, qt.judul,
            qt.pertanyaan, qt.aktif, qt.dibuat_pada,
            qt.dosen_id, d.nama AS dosen_nama, d.prodi AS dosen_prodi
       FROM questionnaire_templates qt
       LEFT JOIN dosen d ON d.id = qt.dosen_id
      WHERE qt.id = :id`,
    { id }
  );
  const row = rows[0];
  if (!row) return null;
  // MariaDB menyimpan kolom JSON sebagai LONGTEXT (bukan tipe JSON asli
  // seperti MySQL), jadi mysql2 TIDAK auto-parse jadi array/object —
  // harus di-parse manual di sini.
  if (typeof row.pertanyaan === 'string') row.pertanyaan = JSON.parse(row.pertanyaan);
  return row;
}

async function listTemplate({ jenis, semester, aktif, dosenId } = {}) {
  const kondisi = [];
  const params = {};
  if (jenis) { kondisi.push('qt.jenis = :jenis'); params.jenis = jenis; }
  if (semester) { kondisi.push('qt.semester = :semester'); params.semester = semester; }
  if (aktif !== undefined) { kondisi.push('qt.aktif = :aktif'); params.aktif = aktif ? 1 : 0; }
  if (dosenId) { kondisi.push('qt.dosen_id = :dosenId'); params.dosenId = dosenId; }

  const where = kondisi.length ? `WHERE ${kondisi.join(' AND ')}` : '';
  const [rows] = await pool.query(
    `SELECT qt.id, qt.kode_template, qt.jenis, qt.semester, qt.judul,
            qt.pertanyaan, qt.aktif, qt.dibuat_pada,
            qt.dosen_id, d.nama AS dosen_nama, d.prodi AS dosen_prodi
       FROM questionnaire_templates qt
       LEFT JOIN dosen d ON d.id = qt.dosen_id
       ${where}
      ORDER BY qt.dibuat_pada DESC`,
    params
  );
  // Sama seperti getTemplateById: MariaDB tidak auto-parse kolom JSON.
  rows.forEach((row) => {
    if (typeof row.pertanyaan === 'string') row.pertanyaan = JSON.parse(row.pertanyaan);
  });
  return rows;
}

/**
 * Contoh pemanfaatan operator JSON MySQL: mencari template yang
 * memiliki pertanyaan tertentu berdasarkan isi teksnya (JSON_SEARCH),
 * berguna misalnya untuk audit pertanyaan yang berulang tiap semester.
 */
async function cariTemplateBerdasarkanTeksPertanyaan(kataKunci) {
  const [rows] = await pool.query(
    `SELECT id, kode_template, semester, judul
       FROM questionnaire_templates
      WHERE JSON_SEARCH(pertanyaan, 'one', :pola) IS NOT NULL`,
    { pola: `%${kataKunci}%` }
  );
  return rows;
}

/**
 * Hapus template. Karena `responses.template_id` dan
 * `submission_tracker.template_id` di-declare ON DELETE CASCADE,
 * menghapus template juga otomatis menghapus semua jawaban &
 * status pengisian yang terkait — peringatan ini WAJIB ditampilkan
 * ke dosen di sisi frontend sebelum konfirmasi hapus.
 */
async function hapusTemplate(id) {
  const [result] = await pool.query(
    `DELETE FROM questionnaire_templates WHERE id = :id`,
    { id }
  );
  if (result.affectedRows === 0) {
    const err = new Error('Template tidak ditemukan.');
    err.status = 404;
    throw err;
  }
}

module.exports = {
  buatTemplate,
  perbaruiPertanyaan,
  getTemplateById,
  listTemplate,
  cariTemplateBerdasarkanTeksPertanyaan,
  hapusTemplate,
};