const { pool } = require('../config/db');
const { cosineSimilarity } = require('../utils/sentiment');

/**
 * Ringkasan sentimen (untuk dashboard: berapa % keluhan negatif
 * tentang fasilitas vs dosen pada suatu template/semester).
 * dosenId opsional: kalau diisi, hasil dibatasi ke komentar milik
 * dosen tsb (dosen_id = dosenId) DITAMBAH komentar umum yang tidak
 * ditujukan ke dosen manapun (dosen_id IS NULL, mis. keluhan fasilitas)
 * — dosen tetap tidak bisa melihat komentar milik dosen LAIN.
 */
async function ringkasanSentimen(templateId, dosenId = null) {
  const params = { templateId };
  let extra = '';
  if (dosenId) { extra = ' AND (dosen_id = :dosenId OR dosen_id IS NULL)'; params.dosenId = dosenId; }
  const [rows] = await pool.query(
    `SELECT sentimen_kategori, sentimen_label, COUNT(*) AS jumlah
       FROM responses
      WHERE template_id = :templateId
        AND sentimen_label IS NOT NULL
        ${extra}
      GROUP BY sentimen_kategori, sentimen_label
      ORDER BY sentimen_kategori, sentimen_label`,
    params
  );
  return rows;
}

/**
 * Ambil komentar-komentar bersentimen negatif untuk kategori tertentu
 * (mis. fasilitas) — daftar prioritas yang perlu ditindaklanjuti prodi.
 * dosenId opsional: sama seperti ringkasanSentimen — komentar milik
 * dosen ybs + komentar umum (dosen_id NULL), tidak pernah komentar
 * dosen lain.
 */
async function keluhanNegatif(templateId, kategori, dosenId = null) {
  const params = { templateId, kategori };
  let extra = '';
  if (dosenId) { extra = ' AND (dosen_id = :dosenId OR dosen_id IS NULL)'; params.dosenId = dosenId; }
  const [rows] = await pool.query(
    `SELECT id, komentar_teks, dikirim_pada
       FROM responses
      WHERE template_id = :templateId
        AND sentimen_label = 'negatif'
        AND sentimen_kategori = :kategori
        ${extra}
      ORDER BY dikirim_pada DESC`,
    params
  );
  return rows;
}

/**
 * VECTOR SEARCH: cari komentar lain yang paling MIRIP (cosine similarity)
 * dengan sebuah komentar acuan — berguna untuk mengelompokkan keluhan
 * yang senada meski kalimatnya berbeda-beda ("wifi lambat" vs
 * "internet di kelas suka putus").
 */
async function cariKomentarMirip(responseId, limit = 5) {
  const [[acuan]] = await pool.query(
    `SELECT komentar_vector, template_id FROM responses WHERE id = :id`,
    { id: responseId }
  );
  if (!acuan || !acuan.komentar_vector) {
    return { acuan: null, mirip: [] };
  }
  // MariaDB: kolom JSON balik sebagai string, harus di-parse manual.
  if (typeof acuan.komentar_vector === 'string') acuan.komentar_vector = JSON.parse(acuan.komentar_vector);

  const [kandidat] = await pool.query(
    `SELECT id, komentar_teks, komentar_vector
       FROM responses
      WHERE template_id = :templateId
        AND id != :id
        AND komentar_vector IS NOT NULL`,
    { templateId: acuan.template_id, id: responseId }
  );
  kandidat.forEach((k) => {
    if (typeof k.komentar_vector === 'string') k.komentar_vector = JSON.parse(k.komentar_vector);
  });

  const skor = kandidat
    .map((k) => ({
      id: k.id,
      komentar_teks: k.komentar_teks,
      similarity: cosineSimilarity(acuan.komentar_vector, k.komentar_vector),
    }))
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, limit);

  return { acuan, mirip: skor };
}

/**
 * K-MEANS di atas cosine similarity — inti algoritma clustering.
 * Fungsi murni (tidak menyentuh DB), dipakai baik oleh clusterKomentar()
 * di bawah (dipanggil dari tombol UI) maupun scripts/clusterComments.js
 * (dipanggil dari cron/batch job) — SATU sumber logika, bukan dua
 * implementasi terpisah yang bisa saling tidak sinkron.
 */
function kmeansCosine(vectors, k, maxIter = 25) {
  const dim = vectors[0].length;
  let centroids = vectors
    .filter((_, i) => i % Math.ceil(vectors.length / k) === 0)
    .slice(0, k);

  let assignments = new Array(vectors.length).fill(0);

  for (let iter = 0; iter < maxIter; iter++) {
    let changed = false;
    vectors.forEach((v, i) => {
      let best = 0;
      let bestSim = -Infinity;
      centroids.forEach((c, ci) => {
        const sim = cosineSimilarity(v, c);
        if (sim > bestSim) { bestSim = sim; best = ci; }
      });
      if (assignments[i] !== best) changed = true;
      assignments[i] = best;
    });

    const sums = Array.from({ length: k }, () => new Array(dim).fill(0));
    const counts = new Array(k).fill(0);
    vectors.forEach((v, i) => {
      const c = assignments[i];
      counts[c] += 1;
      v.forEach((val, d) => { sums[c][d] += val; });
    });
    centroids = sums.map((sum, ci) => {
      if (counts[ci] === 0) return centroids[ci];
      const norm = Math.sqrt(sum.reduce((s, x) => s + x * x, 0)) || 1;
      return sum.map((x) => x / norm);
    });

    if (!changed) break;
  }
  return assignments;
}

/**
 * Clustering komentar untuk SATU template — dipanggil langsung dari
 * tombol "Kelompokkan Komentar" di halaman Analisis Sentimen (dulu ini
 * HANYA bisa dijalankan lewat `npm run cluster-comments` di terminal,
 * terpisah dari aplikasi web; sekarang tersedia on-demand dari UI).
 *
 * dosenId opsional, dengan aturan privasi yang SAMA seperti
 * ringkasanSentimen/keluhanNegatif: kalau diisi, komentar yang
 * dikelompokkan hanya milik dosen tsb (dosen_id = dosenId) DITAMBAH
 * komentar umum (dosen_id IS NULL) — tidak pernah komentar dosen lain.
 */
async function clusterKomentar(templateId, k = 3, dosenId = null) {
  const params = { templateId };
  let extra = '';
  if (dosenId) { extra = ' AND (dosen_id = :dosenId OR dosen_id IS NULL)'; params.dosenId = dosenId; }

  const [rows] = await pool.query(
    `SELECT id, komentar_teks, komentar_vector, sentimen_label, sentimen_kategori
       FROM responses
      WHERE template_id = :templateId
        AND komentar_vector IS NOT NULL
        ${extra}`,
    params
  );
  // MariaDB: kolom JSON balik sebagai string, harus di-parse manual.
  rows.forEach((r) => {
    if (typeof r.komentar_vector === 'string') r.komentar_vector = JSON.parse(r.komentar_vector);
  });

  if (rows.length < k) {
    return { cukupData: false, totalKomentar: rows.length, kDiminta: k, klaster: [] };
  }

  const vectors = rows.map((r) => r.komentar_vector);
  const assignments = kmeansCosine(vectors, k);

  const klaster = Array.from({ length: k }, () => []);
  rows.forEach((r, i) => {
    klaster[assignments[i]].push({
      id: r.id,
      komentarTeks: r.komentar_teks,
      sentimen: r.sentimen_label,
      kategori: r.sentimen_kategori,
    });
  });

  return {
    cukupData: true,
    totalKomentar: rows.length,
    kDiminta: k,
    klaster: klaster.map((items, idx) => ({ klaster: idx, jumlah: items.length, komentar: items })),
  };
}

module.exports = {
  ringkasanSentimen, keluhanNegatif, cariKomentarMirip, kmeansCosine, clusterKomentar,
};