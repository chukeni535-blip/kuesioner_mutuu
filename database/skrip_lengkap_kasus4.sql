-- =====================================================================
-- SKRIP SQL LENGKAP — Kasus 4: Sistem Pengelola Evaluasi Mutu &
-- Kuesioner Dinamis
--
-- Mencakup 5 hal yang diminta di poin "Skrip File .sql Lengkap":
--   BAGIAN 1 — Pembuatan tabel
--   BAGIAN 2 — Kolom JSON
--   BAGIAN 3 — Tipe VECTOR
--   BAGIAN 4 — Pengaturan ROLES (RBAC)
--   BAGIAN 5 — Indeks optimasi kueri
--
-- FILE INI TERPISAH dari database/schema.sql (yang dipakai aplikasi
-- utama berjalan). Tujuannya murni sebagai BUKTI/DEMONSTRASI untuk
-- laporan — supaya kalau Bagian 3 (VECTOR) error karena versi server
-- kamu belum mendukung, aplikasi utama TIDAK ikut rusak.
--
-- CARA PAKAI:
--   1. Jalankan BAGIAN 0 dulu, screenshot hasilnya (bukti versi server).
--   2. Jalankan BAGIAN 1, 2, 4, 5 — ini jalan di MySQL 8+ / MariaDB 10.5+
--      (hampir pasti kompatibel dengan XAMPP kamu).
--   3. Coba jalankan BAGIAN 3 (VECTOR). Kalau muncul error
--      "You have an error in your SQL syntax ... near 'VECTOR'", itu
--      artinya versi server kamu di bawah MariaDB 11.7 / MySQL 9.0 —
--      screenshot error itu SAH sebagai bukti pengujian, lalu di
--      laporan jelaskan: sistem utama (schema.sql) sengaja memakai
--      kolom JSON sebagai pengganti portable (lihat catatan di bagian
--      akhir file ini).
-- =====================================================================


-- ============ BAGIAN 0: Cek versi server (screenshot ini duluan) ============
SELECT VERSION() AS versi_server;


-- ============ BAGIAN 1: PEMBUATAN TABEL ============
CREATE DATABASE IF NOT EXISTS kuesioner_mutu_demo
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE kuesioner_mutu_demo;

CREATE TABLE questionnaire_templates (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  kode_template VARCHAR(50) NOT NULL UNIQUE,
  jenis         ENUM('evaluasi_dosen', 'kepuasan_fasilitas', 'tracer_study') NOT NULL,
  semester      VARCHAR(20) NOT NULL,
  judul         VARCHAR(255) NOT NULL,
  pertanyaan    JSON NOT NULL,                 -- lihat BAGIAN 2
  aktif         BOOLEAN NOT NULL DEFAULT TRUE,
  dibuat_pada   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_pertanyaan_array CHECK (JSON_TYPE(pertanyaan) = 'ARRAY')
) ENGINE=InnoDB;

CREATE TABLE dosen (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nama           VARCHAR(150) NOT NULL,
  prodi          VARCHAR(100) NOT NULL,
  nidn           VARCHAR(20) NULL UNIQUE,
  password_hash  CHAR(60) NULL,
  terdaftar_pada TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE mahasiswa (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nama           VARCHAR(150) NOT NULL,
  prodi          VARCHAR(100) NOT NULL,
  nim            VARCHAR(30) NOT NULL UNIQUE,
  password_hash  CHAR(60) NOT NULL,
  terdaftar_pada TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE submission_tracker (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nim_hash      CHAR(64) NOT NULL,             -- SHA2(NIM+salt) — lihat Kasus 4 poin Keamanan
  template_id   INT UNSIGNED NOT NULL,
  sudah_isi     BOOLEAN NOT NULL DEFAULT TRUE,
  diisi_pada    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uniq_nim_template (nim_hash, template_id),
  CONSTRAINT fk_tracker_template FOREIGN KEY (template_id)
    REFERENCES questionnaire_templates(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE responses (
  id                 BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  template_id        INT UNSIGNED NOT NULL,
  dosen_id           INT UNSIGNED NULL,
  respondent_token   CHAR(36) NOT NULL,
  jawaban            JSON NOT NULL,             -- lihat BAGIAN 2
  komentar_teks      TEXT NULL,
  komentar_vector    JSON NULL,                 -- vektor gaya-portable (dipakai schema.sql utama)
  sentimen_label      ENUM('positif','netral','negatif') NULL,
  sentimen_kategori   ENUM('fasilitas','dosen','umum') NULL,
  dikirim_pada       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_jawaban_object CHECK (JSON_TYPE(jawaban) = 'OBJECT'),
  CONSTRAINT fk_resp_template FOREIGN KEY (template_id)
    REFERENCES questionnaire_templates(id) ON DELETE CASCADE,
  CONSTRAINT fk_resp_dosen FOREIGN KEY (dosen_id)
    REFERENCES dosen(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE dosen_rating_summary (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  dosen_id        INT UNSIGNED NOT NULL,
  template_id     INT UNSIGNED NOT NULL,
  semester        VARCHAR(20) NOT NULL,
  total_respons   INT UNSIGNED NOT NULL DEFAULT 0,
  total_skor      DOUBLE NOT NULL DEFAULT 0,
  rata_rata       DOUBLE GENERATED ALWAYS AS (
                     IF(total_respons = 0, 0, total_skor / total_respons)
                   ) STORED,
  diperbarui_pada TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uniq_dosen_template (dosen_id, template_id)
) ENGINE=InnoDB;

-- data contoh biar ada isinya saat screenshot
INSERT INTO dosen (nama, prodi) VALUES
  ('Dr. Andi Wijaya, M.Kom', 'Teknik Informatika'),
  ('Siti Rahmawati, M.T.', 'Sistem Informasi');

INSERT INTO questionnaire_templates (kode_template, jenis, semester, judul, pertanyaan) VALUES
(
  'EVDSN-2026-1', 'evaluasi_dosen', 'Genap-2026',
  'Evaluasi Kinerja Dosen Semester Genap 2026',
  JSON_ARRAY(
    JSON_OBJECT('id','q1','teks','Dosen menjelaskan materi dengan jelas','tipe','likert','skala',5),
    JSON_OBJECT('id','q2','teks','Kritik dan saran','tipe','esai')
  )
);


-- ============ BAGIAN 2: KOLOM JSON (NoSQL-style) ============
-- Kolom `pertanyaan` & `jawaban` di atas SUDAH bertipe JSON (lihat BAGIAN 1).
-- Berikut contoh query yang membuktikan kolom JSON itu benar-benar bisa
-- "digali" isinya (bukan sekadar teks biasa) — screenshot hasil query ini:

-- ambil teks pertanyaan pertama dari array JSON
SELECT kode_template,
       JSON_EXTRACT(pertanyaan, '$[0].teks') AS pertanyaan_pertama,
       JSON_LENGTH(pertanyaan)               AS jumlah_pertanyaan
  FROM questionnaire_templates;

-- cari template yang punya pertanyaan mengandung kata tertentu
SELECT kode_template, judul
  FROM questionnaire_templates
 WHERE JSON_SEARCH(pertanyaan, 'one', '%materi%') IS NOT NULL;

-- validasi struktur: coba insert pertanyaan yang BUKAN array -> harus GAGAL
-- (uncomment untuk membuktikan CONSTRAINT chk_pertanyaan_array bekerja)
-- INSERT INTO questionnaire_templates (kode_template, jenis, semester, judul, pertanyaan)
-- VALUES ('SALAH-1', 'evaluasi_dosen', 'Genap-2026', 'Contoh gagal', JSON_OBJECT('bukan','array'));


-- ============ BAGIAN 3: TIPE VECTOR ============
-- HANYA berjalan di MariaDB 11.7+ atau MySQL 9.0+. Kalau error, itu bukti
-- versi server kamu belum mendukung — screenshot error-nya, itu tetap
-- sah sebagai bukti pengujian kompatibilitas.
--
-- Tabel demo TERPISAH (bukan menambah kolom ke `responses`) supaya
-- kolom VECTOR bisa NOT NULL (syarat wajib untuk VECTOR INDEX di MariaDB),
-- tanpa mengubah struktur tabel utama yang dipakai aplikasi berjalan.

CREATE TABLE demo_vector_komentar (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  komentar   TEXT NOT NULL,
  embedding  VECTOR(4) NOT NULL,             -- dipendekkan jadi 4 dimensi biar gampang dibaca;
                                              -- sistem utama pakai 64 dimensi (lihat src/utils/sentiment.js)
  VECTOR INDEX idx_embedding (embedding) M=8 DISTANCE=cosine
) ENGINE=InnoDB;

-- contoh insert vektor (angka di sini ilustratif, mewakili "arah makna" komentar)
INSERT INTO demo_vector_komentar (komentar, embedding) VALUES
  ('Wifi di ruang kelas sering lambat',      Vec_FromText('[0.9, 0.1, 0.0, 0.1]')),
  ('Internet di kelas suka putus-putus',     Vec_FromText('[0.85, 0.15, 0.05, 0.05]')),
  ('Dosen menjelaskan materi dengan sangat jelas', Vec_FromText('[0.05, 0.9, 0.1, 0.0]')),
  ('Penjelasan dosen mudah dipahami',        Vec_FromText('[0.1, 0.85, 0.05, 0.05]')),
  ('AC di ruang kelas sering mati',          Vec_FromText('[0.8, 0.05, 0.2, 0.0]'));

-- VECTOR SEARCH: cari 3 komentar paling MIRIP dengan komentar #1 (wifi lambat)
SELECT id, komentar,
       VEC_DISTANCE_COSINE(embedding, (SELECT embedding FROM demo_vector_komentar WHERE id = 1)) AS jarak
  FROM demo_vector_komentar
 WHERE id != 1
 ORDER BY jarak ASC
 LIMIT 3;


-- ============ BAGIAN 4: ROLES (RBAC) ============
-- RBAC di level DATABASE (bukan cuma di level aplikasi Express) — dua
-- role sesuai 2 role login yang ada di aplikasi: dosen & mahasiswa.

CREATE ROLE IF NOT EXISTS 'role_dosen', 'role_mahasiswa';

-- role_dosen: kelola template & data dosen, lihat hasil evaluasi (tanpa
-- bisa mengubah/menghapus jawaban mahasiswa -> integritas data terjaga)
GRANT SELECT, INSERT, UPDATE ON kuesioner_mutu_demo.questionnaire_templates TO 'role_dosen';
GRANT SELECT, INSERT, UPDATE, DELETE ON kuesioner_mutu_demo.dosen TO 'role_dosen';
GRANT SELECT ON kuesioner_mutu_demo.responses TO 'role_dosen';
GRANT SELECT ON kuesioner_mutu_demo.dosen_rating_summary TO 'role_dosen';

-- role_mahasiswa: hanya baca template & submit jawaban baru (INSERT saja,
-- tidak ada UPDATE/DELETE di `responses` -> mahasiswa tidak bisa mengubah
-- jawaban orang lain ataupun miliknya sendiri setelah dikirim)
GRANT SELECT ON kuesioner_mutu_demo.questionnaire_templates TO 'role_mahasiswa';
GRANT SELECT ON kuesioner_mutu_demo.dosen TO 'role_mahasiswa';
GRANT SELECT, INSERT ON kuesioner_mutu_demo.responses TO 'role_mahasiswa';
GRANT SELECT, INSERT ON kuesioner_mutu_demo.submission_tracker TO 'role_mahasiswa';

-- contoh akun nyata yang dipasangkan ke tiap role
CREATE USER IF NOT EXISTS 'contoh_dosen'@'localhost' IDENTIFIED BY 'GantiPasswordDosen!123';
GRANT 'role_dosen' TO 'contoh_dosen'@'localhost';
SET DEFAULT ROLE 'role_dosen' TO 'contoh_dosen'@'localhost';

CREATE USER IF NOT EXISTS 'contoh_mahasiswa'@'localhost' IDENTIFIED BY 'GantiPasswordMhs!123';
GRANT 'role_mahasiswa' TO 'contoh_mahasiswa'@'localhost';
SET DEFAULT ROLE 'role_mahasiswa' TO 'contoh_mahasiswa'@'localhost';

-- screenshot 2 hasil SHOW GRANTS ini sebagai bukti RBAC berjalan
SHOW GRANTS FOR 'contoh_dosen'@'localhost';
SHOW GRANTS FOR 'contoh_mahasiswa'@'localhost';


-- ============ BAGIAN 5: INDEKS OPTIMASI KUERI ============
-- Indeks dasar (ikut dibuat otomatis lewat UNIQUE/FOREIGN KEY di atas):
--   questionnaire_templates.kode_template (UNIQUE)
--   submission_tracker (nim_hash, template_id) (UNIQUE)
--   dosen_rating_summary (dosen_id, template_id) (UNIQUE)
--
-- Indeks tambahan untuk pola kueri yang sering dipakai aplikasi:
CREATE INDEX idx_jenis_semester   ON questionnaire_templates (jenis, semester);
CREATE INDEX idx_aktif            ON questionnaire_templates (aktif);
CREATE INDEX idx_nim_hash         ON submission_tracker (nim_hash);
CREATE INDEX idx_template         ON responses (template_id);
CREATE INDEX idx_dosen_template   ON responses (dosen_id, template_id);
CREATE INDEX idx_sentimen         ON responses (sentimen_label, sentimen_kategori);
CREATE INDEX idx_semester         ON dosen_rating_summary (semester);

-- Bandingkan EXPLAIN sebelum & sesudah index ada (untuk lampiran laporan
-- poin "bukti screenshot EXPLAIN ANALYZE sebelum/sesudah optimasi"):
--   1) Jalankan EXPLAIN di bawah ini SEKARANG (index sudah ada) -> screenshot.
--   2) Untuk versi "sebelum", DROP salah satu index di atas dulu
--      (mis. DROP INDEX idx_dosen_template ON responses;), jalankan
--      EXPLAIN yang sama, screenshot, lalu CREATE INDEX lagi seperti semula.
EXPLAIN SELECT * FROM responses WHERE dosen_id = 1 AND template_id = 1;
EXPLAIN SELECT * FROM questionnaire_templates WHERE jenis = 'evaluasi_dosen' AND semester = 'Genap-2026';


-- =====================================================================
-- CATATAN UNTUK LAPORAN — kenapa sistem UTAMA (database/schema.sql)
-- TIDAK memakai tipe VECTOR asli, tetap pakai kolom JSON:
--
-- Tipe VECTOR baru tersedia di MariaDB 11.7+ (GA di 11.8 LTS, awal 2025)
-- atau MySQL 9.0+. Banyak instalasi XAMPP masih memakai MariaDB versi
-- lebih lama yang belum mendukungnya. Supaya sistem tetap bisa di-install
-- dan dijalankan di lingkungan kampus manapun (portabilitas), kolom
-- `komentar_vector` di schema.sql utama sengaja memakai tipe JSON (array
-- angka) sebagai representasi vektor, dengan cosine similarity dihitung
-- di kode aplikasi (src/utils/sentiment.js), bukan native SQL.
--
-- BAGIAN 3 di atas membuktikan pemahaman & kesiapan migrasi: begitu
-- server di-upgrade ke MariaDB 11.7+/MySQL 9+, tinggal ganti tipe kolom
-- jadi VECTOR(64) dan pindahkan perhitungan jarak dari JS ke
-- VEC_DISTANCE_COSINE() native SQL — tanpa mengubah desain data lainnya.
-- =====================================================================
