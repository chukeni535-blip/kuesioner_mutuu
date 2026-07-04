const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
require('dotenv').config();

const SALT = process.env.NIM_HASH_SALT;
if (!SALT) {
  throw new Error('NIM_HASH_SALT belum diset di .env — wajib ada untuk anonimisasi.');
}

/**
 * KEAMANAN & UU PDP (MUTLAK):
 * NIM mahasiswa TIDAK PERNAH disimpan dalam bentuk asli di database.
 * Fungsi ini menghasilkan hash SHA-256 satu arah dari (NIM + salt rahasia).
 *
 * Hash ini dipakai HANYA di tabel `submission_tracker`, untuk mengecek
 * status "sudah mengisi kuesioner" (syarat melihat nilai/KRS, dsb).
 * Hash TIDAK BISA dibalik ke NIM asli, dan TIDAK PERNAH disimpan
 * bersama tabel `responses` (jawaban kuesioner).
 */
function hashNim(nim) {
  if (!nim || typeof nim !== 'string') {
    throw new Error('NIM tidak valid.');
  }
  return crypto
    .createHash('sha256')
    .update(nim.trim() + SALT)
    .digest('hex'); // setara SHA2(nim, 256) di MySQL
}

/**
 * Token responden: UUID acak yang di-generate BARU setiap kali submit,
 * SAMA SEKALI TIDAK diturunkan dari NIM. Ini yang membuat jawaban
 * "terputus" secara struktural dari identitas mahasiswa —
 * bukan sekadar disembunyikan di aplikasi, tapi memang tidak ada
 * relasi matematis/basis data yang menghubungkan keduanya.
 */
function generateRespondentToken() {
  return uuidv4();
}

module.exports = { hashNim, generateRespondentToken };
