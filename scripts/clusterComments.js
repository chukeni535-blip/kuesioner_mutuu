/**
 * Script batch (dijalankan berkala, mis. cron tiap malam) untuk
 * mengelompokkan komentar mahasiswa secara OTOMATIS berdasarkan
 * kemiripan vektor (k-means di atas cosine similarity).
 *
 * Memakai fungsi yang SAMA dengan yang dipanggil tombol "Kelompokkan
 * Komentar" di halaman Analisis Sentimen (src/services/sentimentService.js)
 * — jadi hasil clustering lewat cron dan lewat UI selalu konsisten,
 * bukan dua implementasi terpisah.
 *
 * Jalankan: npm run cluster-comments -- --templateId=1 --k=3
 */
require('dotenv').config();
const { pool } = require('../src/config/db');
const { clusterKomentar } = require('../src/services/sentimentService');

function parseArgs() {
  const args = {};
  process.argv.slice(2).forEach((a) => {
    const [k, v] = a.replace(/^--/, '').split('=');
    args[k] = v;
  });
  return args;
}

(async () => {
  const { templateId, k = 3 } = parseArgs();
  if (!templateId) {
    console.error('Gunakan: node scripts/clusterComments.js --templateId=1 --k=3');
    process.exit(1);
  }

  const hasil = await clusterKomentar(Number(templateId), Number(k));

  if (!hasil.cukupData) {
    console.log(`Jumlah komentar (${hasil.totalKomentar}) terlalu sedikit untuk k=${hasil.kDiminta}.`);
    await pool.end();
    process.exit(0);
  }

  console.log(`\n=== Hasil Clustering Komentar (template ${templateId}, k=${k}) ===`);
  hasil.klaster.forEach((c) => {
    console.log(`\nKlaster ${c.klaster} (${c.jumlah} komentar):`);
    c.komentar.forEach((it) => console.log(`  - [#${it.id}] (${it.sentimen}/${it.kategori}) ${it.komentarTeks}`));
  });

  await pool.end();
})();
