const { pool } = require('../config/db');

/**
 * Data referensi dosen — dipakai sebagai master data agar admin/prodi
 * tidak perlu memasukkan ID dosen secara manual saat membuat kuesioner
 * evaluasi_dosen. Bukan bagian dari 4 pilar teknis di soal, tapi
 * pelengkap agar sistem bisa dipakai end-to-end tanpa isi manual ke DB.
 */

async function listDosen() {
  const [rows] = await pool.query(
    'SELECT id, nama, prodi, nidn FROM dosen ORDER BY nama ASC'
  );
  return rows;
}

async function getDosenById(id) {
  const [rows] = await pool.query(
    'SELECT id, nama, prodi, nidn FROM dosen WHERE id = :id',
    { id }
  );
  return rows[0] || null;
}

async function buatDosen({ nama, prodi }) {
  const [result] = await pool.query(
    'INSERT INTO dosen (nama, prodi) VALUES (:nama, :prodi)',
    { nama, prodi }
  );
  return { id: result.insertId, nama, prodi };
}

async function perbaruiDosen(id, { nama, prodi }) {
  const [result] = await pool.query(
    'UPDATE dosen SET nama = :nama, prodi = :prodi WHERE id = :id',
    { id, nama, prodi }
  );
  if (result.affectedRows === 0) {
    const err = new Error('Dosen tidak ditemukan.');
    err.status = 404;
    throw err;
  }
  return { id: Number(id), nama, prodi };
}

async function hapusDosen(id) {
  const [result] = await pool.query('DELETE FROM dosen WHERE id = :id', { id });
  if (result.affectedRows === 0) {
    const err = new Error('Dosen tidak ditemukan.');
    err.status = 404;
    throw err;
  }
}

module.exports = { listDosen, getDosenById, buatDosen, perbaruiDosen, hapusDosen };
