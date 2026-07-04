-- =====================================================================
-- MIGRASI: sistem login (jalankan bagian yang BELUM ada di database
-- kamu saja — cek dulu dengan DESCRIBE dosen; / SHOW TABLES; sebelum
-- menjalankan, supaya tidak kena "Duplicate column" error).
-- =====================================================================
USE kuesioner_mutu;

-- 1) Kalau tabel dosen belum punya kolom login:
ALTER TABLE dosen
  ADD COLUMN nidn VARCHAR(20) NULL UNIQUE AFTER prodi,
  ADD COLUMN password_hash CHAR(60) NULL AFTER nidn,
  ADD COLUMN terdaftar_pada TIMESTAMP DEFAULT CURRENT_TIMESTAMP AFTER password_hash;

-- 2) Kalau tabel mahasiswa belum ada sama sekali:
CREATE TABLE IF NOT EXISTS mahasiswa (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nama           VARCHAR(150) NOT NULL,
  prodi          VARCHAR(100) NOT NULL,
  nim            VARCHAR(30) NOT NULL UNIQUE,
  password_hash  CHAR(60) NOT NULL,
  terdaftar_pada TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 3) Kalau tabel mahasiswa SUDAH ada tapi belum ada kolom prodi
--    (mis. kamu sempat menjalankan versi sebelumnya):
ALTER TABLE mahasiswa
  ADD COLUMN prodi VARCHAR(100) NOT NULL AFTER nama;
