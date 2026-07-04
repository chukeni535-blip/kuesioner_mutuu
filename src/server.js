require('dotenv').config();
const app = require('./app');
const { testConnection } = require('./config/db');
const { prewarmEmbedder } = require('./utils/sentiment');

const PORT = process.env.PORT || 3000;

(async () => {
  try {
    await testConnection();
    app.listen(PORT, () => {
      console.log(`[SERVER] Sistem Evaluasi Mutu & Kuesioner Dinamis berjalan di port ${PORT}`);
    });
    // Non-blocking: server tetap bisa terima request lain sambil model
    // AI dimuat/diunduh di latar belakang. Submit pertama sebelum model
    // siap otomatis pakai fallback feature-hashing (lihat sentiment.js).
    prewarmEmbedder();
  } catch (err) {
    console.error('[FATAL] Gagal konek ke database:', err.message);
    process.exit(1);
  }
})();
