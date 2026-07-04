const bcrypt = require('bcryptjs');
require('dotenv').config();
const { pool } = require('../config/db');

/**
 * SISTEM LOGIN — 2 role: dosen dan mahasiswa. Tidak ada role admin
 * terpisah; pengelolaan data (dosen, template) dilakukan oleh dosen
 * yang sudah login — dosen berperan ganda sebagai pengelola sistem.
 *
 * - Mahasiswa & dosen WAJIB registrasi dulu sebelum bisa login (data
 *   disimpan di tabel `mahasiswa` / `dosen`). Password yang dipakai
 *   memang sengaja sama dengan NIM/NIDN (skema umum sistem akademik),
 *   tapi tetap disimpan sebagai hash bcrypt, bukan teks polos.
 * - Login/registrasi ini terpisah dari anonimisasi jawaban kuesioner:
 *   tabel `responses` tetap tidak pernah menyimpan NIM/nama mahasiswa.
 */

async function registerMahasiswa({ nama, prodi, nim }) {
  nama = (nama || '').trim();
  prodi = (prodi || '').trim();
  nim = (nim || '').trim();
  if (!nama || !prodi || !nim) {
    const err = new Error('Nama, program studi, dan NIM wajib diisi.');
    err.status = 400; throw err;
  }
  const [existing] = await pool.query('SELECT id FROM mahasiswa WHERE nim = :nim', { nim });
  if (existing.length) {
    const err = new Error('NIM ini sudah terdaftar. Silakan masuk (login).');
    err.status = 409; throw err;
  }
  const password_hash = await bcrypt.hash(nim, 10);
  const [result] = await pool.query(
    'INSERT INTO mahasiswa (nama, prodi, nim, password_hash) VALUES (:nama, :prodi, :nim, :password_hash)',
    { nama, prodi, nim, password_hash }
  );
  return { id: result.insertId, nama, prodi, nim };
}

async function loginMahasiswa({ nama, nim }) {
  nama = (nama || '').trim();
  nim = (nim || '').trim();
  const [rows] = await pool.query('SELECT * FROM mahasiswa WHERE nim = :nim', { nim });
  const row = rows[0];
  if (!row) {
    const err = new Error('NIM belum terdaftar. Silakan daftar dulu.');
    err.status = 401; throw err;
  }
  const namaCocok = row.nama.trim().toLowerCase() === nama.toLowerCase();
  const nimCocok = await bcrypt.compare(nim, row.password_hash);
  if (!namaCocok || !nimCocok) {
    const err = new Error('Nama atau NIM tidak sesuai data terdaftar.');
    err.status = 401; throw err;
  }
  return { id: row.id, nama: row.nama, prodi: row.prodi, nim: row.nim, role: 'mahasiswa' };
}

async function registerDosen({ nama, prodi, nidn }) {
  nama = (nama || '').trim();
  prodi = (prodi || '').trim();
  nidn = (nidn || '').trim();
  if (!nama || !prodi || !nidn) {
    const err = new Error('Nama, program studi, dan NIDN wajib diisi.');
    err.status = 400; throw err;
  }
  const [existingNidn] = await pool.query('SELECT id FROM dosen WHERE nidn = :nidn', { nidn });
  if (existingNidn.length) {
    const err = new Error('NIDN ini sudah terdaftar. Silakan masuk (login).');
    err.status = 409; throw err;
  }
  const password_hash = await bcrypt.hash(nidn, 10);

  // Kalau dosen lain sudah pernah menambahkan nama dosen ini sebagai
  // data referensi (lewat "Kelola Dosen") tapi belum punya akun, klaim
  // baris itu. Kalau belum ada sama sekali, buat baris baru.
  const [claimable] = await pool.query(
    'SELECT id FROM dosen WHERE LOWER(nama) = LOWER(:nama) AND nidn IS NULL LIMIT 1',
    { nama }
  );
  if (claimable.length) {
    const id = claimable[0].id;
    await pool.query(
      'UPDATE dosen SET nidn = :nidn, prodi = :prodi, password_hash = :password_hash WHERE id = :id',
      { id, nidn, prodi, password_hash }
    );
    return { id, nama, prodi, nidn };
  }
  const [result] = await pool.query(
    'INSERT INTO dosen (nama, prodi, nidn, password_hash) VALUES (:nama, :prodi, :nidn, :password_hash)',
    { nama, prodi, nidn, password_hash }
  );
  return { id: result.insertId, nama, prodi, nidn };
}

async function loginDosen({ nama, nidn }) {
  nama = (nama || '').trim();
  nidn = (nidn || '').trim();
  const [rows] = await pool.query('SELECT * FROM dosen WHERE nidn = :nidn', { nidn });
  const row = rows[0];
  if (!row || !row.password_hash) {
    const err = new Error('NIDN belum terdaftar. Silakan daftar dulu.');
    err.status = 401; throw err;
  }
  const namaCocok = row.nama.trim().toLowerCase() === nama.toLowerCase();
  const nidnCocok = await bcrypt.compare(nidn, row.password_hash);
  if (!namaCocok || !nidnCocok) {
    const err = new Error('Nama atau NIDN tidak sesuai data terdaftar.');
    err.status = 401; throw err;
  }
  return { id: row.id, nama: row.nama, prodi: row.prodi, role: 'dosen' };
}

module.exports = { registerMahasiswa, loginMahasiswa, registerDosen, loginDosen };
