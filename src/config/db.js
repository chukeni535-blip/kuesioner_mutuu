const mysql = require('mysql2/promise');
require('dotenv').config();

/**
 * PERFORMANCE ENGINEERING:
 * Connection pool (bukan koneksi tunggal) agar sistem tahan saat
 * ribuan mahasiswa mengisi kuesioner secara bersamaan (peak traffic).
 * - connectionLimit dibatasi agar tidak membanjiri MySQL server.
 * - queueLimit=0 -> request ekstra diantre, bukan langsung ditolak.
 */
const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'kuesioner_mutu',
  waitForConnections: true,
  connectionLimit: parseInt(process.env.DB_CONNECTION_LIMIT || '20', 10),
  queueLimit: 0,
  namedPlaceholders: true,
  // decimal & JSON otomatis di-parse oleh mysql2
});

async function testConnection() {
  const conn = await pool.getConnection();
  try {
    await conn.query('SELECT 1');
    console.log('[DB] Koneksi MySQL berhasil, pool siap digunakan.');
  } finally {
    conn.release();
  }
}

module.exports = { pool, testConnection };
