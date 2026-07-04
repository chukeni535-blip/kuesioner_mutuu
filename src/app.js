const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const session = require('express-session');

const rateLimiter = require('./middleware/rateLimiter');
const errorHandler = require('./middleware/errorHandler');

const authRoutes = require('./routes/authRoutes');
const templateRoutes = require('./routes/templateRoutes');
const responseRoutes = require('./routes/responseRoutes');
const summaryRoutes = require('./routes/summaryRoutes');
const dosenRoutes = require('./routes/dosenRoutes');

const app = express();

// CSP disesuaikan agar frontend (public/) bisa memuat Google Fonts,
// tetap membatasi script hanya dari origin sendiri (tidak ada inline script).
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      ...helmet.contentSecurityPolicy.getDefaultDirectives(),
      'font-src': ["'self'", 'https://fonts.gstatic.com'],
      'style-src': ["'self'", 'https://fonts.googleapis.com', "'unsafe-inline'"],
      'script-src': ["'self'"],
      'img-src': ["'self'", 'data:'],
    },
  },
}));
app.use(cors());
app.use(express.json({ limit: '1mb' }));

// Sesi login (admin/dosen/mahasiswa) — cookie httpOnly, tidak bisa
// dibaca dari JavaScript sisi klien.
app.use(session({
  secret: process.env.SESSION_SECRET || 'ganti-secret-ini-di-env',
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', maxAge: 1000 * 60 * 60 * 8 },
}));

app.use(rateLimiter);

app.get('/health', (req, res) => res.json({ status: 'ok', waktu: new Date().toISOString() }));

app.use('/api/auth', authRoutes);
app.use('/api/templates', templateRoutes);
app.use('/api/responses', responseRoutes);
app.use('/api/summary', summaryRoutes);
app.use('/api/dosen', dosenRoutes);

// Frontend statis (tampilan web) — dibuat di atas API di atas.
app.use(express.static(path.join(__dirname, '..', 'public')));

app.use((req, res) => res.status(404).json({ sukses: false, pesan: 'Endpoint tidak ditemukan.' }));
app.use(errorHandler);

module.exports = app;
