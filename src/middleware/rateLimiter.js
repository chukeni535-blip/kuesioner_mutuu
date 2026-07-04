const rateLimit = require('express-rate-limit');
require('dotenv').config();

/**
 * PERFORMANCE / RESILIENCE: membatasi jumlah request per IP dalam
 * jendela waktu tertentu, agar saat "serentak ribuan mahasiswa"
 * (atau bot/abuse) server & pool koneksi MySQL tidak kolaps.
 */
const limiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000', 10),
  max: parseInt(process.env.RATE_LIMIT_MAX || '120', 10),
  standardHeaders: true,
  legacyHeaders: false,
  message: { sukses: false, pesan: 'Terlalu banyak permintaan, coba lagi sebentar lagi.' },
});

module.exports = limiter;
