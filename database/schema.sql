-- =====================================================================
-- SISTEM PENGELOLA EVALUASI MUTU & KUESIONER DINAMIS
-- Kasus 4 - Skema Database MySQL
-- =====================================================================
CREATE DATABASE IF NOT EXISTS kuesioner_mutu
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE kuesioner_mutu;

-- ---------------------------------------------------------------------
-- 1. NoSQL JSON: Template pertanyaan kuesioner (berubah tiap semester)
--    Disimpan sebagai Array JSON, bukan tabel pertanyaan yang kaku.
-- ---------------------------------------------------------------------
CREATE TABLE questionnaire_templates (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  kode_template VARCHAR(50) NOT NULL UNIQUE,
  jenis         ENUM('evaluasi_dosen', 'kepuasan_fasilitas', 'tracer_study') NOT NULL,
  semester      VARCHAR(20) NOT NULL,             -- contoh: 'Genap-2026'
  judul         VARCHAR(255) NOT NULL,
  -- Array JSON pertanyaan, fleksibel & bisa berubah tiap semester tanpa ALTER TABLE
  -- Contoh isi:
  -- [
  --   {"id":"q1","teks":"Dosen menjelaskan materi dengan jelas","tipe":"likert","skala":5},
  --   {"id":"q2","teks":"Ketepatan waktu mengajar","tipe":"likert","skala":5},
  --   {"id":"q3","teks":"Kritik dan saran","tipe":"esai"}
  -- ]
  pertanyaan    JSON NOT NULL,
  aktif         BOOLEAN NOT NULL DEFAULT TRUE,
  dibuat_pada   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  -- Validasi struktur agar pertanyaan selalu berupa JSON array
  CONSTRAINT chk_pertanyaan_array CHECK (JSON_TYPE(pertanyaan) = 'ARRAY'),
  INDEX idx_jenis_semester (jenis, semester),
  INDEX idx_aktif (aktif)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 2. Anonimisasi (UU PDP - Mutlak)
--    Tabel ini HANYA mencatat status "sudah mengisi" via hash NIM.
--    Tidak ada relasi langsung ke tabel jawaban (responses).
-- ---------------------------------------------------------------------
CREATE TABLE submission_tracker (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nim_hash      CHAR(64) NOT NULL,   -- SHA2(NIM + salt, 256), TIDAK BISA dibalik ke NIM asli
  template_id   INT UNSIGNED NOT NULL,
  sudah_isi     BOOLEAN NOT NULL DEFAULT TRUE,
  diisi_pada    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uniq_nim_template (nim_hash, template_id),
  CONSTRAINT fk_tracker_template FOREIGN KEY (template_id)
    REFERENCES questionnaire_templates(id) ON DELETE CASCADE,
  INDEX idx_nim_hash (nim_hash)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- Data referensi dosen + akun login dosen
--    nidn & password_hash TERISI hanya setelah dosen registrasi sendiri
--    (klik "Daftar" di halaman login) — sebelum itu baris dosen yang
--    dibuat admin lewat "Kelola Dosen" hanya berupa data referensi.
-- ---------------------------------------------------------------------
CREATE TABLE dosen (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nama           VARCHAR(150) NOT NULL,
  prodi          VARCHAR(100) NOT NULL,
  nidn           VARCHAR(20) NULL UNIQUE,
  password_hash  CHAR(60) NULL,
  terdaftar_pada TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- Akun login mahasiswa (terpisah dari tabel submission_tracker/responses
-- yang dianonimkan). Tabel ini menyimpan identitas untuk keperluan
-- login saja; jawaban kuesioner tetap tidak pernah tertaut ke sini.
-- ---------------------------------------------------------------------
CREATE TABLE mahasiswa (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nama           VARCHAR(150) NOT NULL,
  prodi          VARCHAR(100) NOT NULL,
  nim            VARCHAR(30) NOT NULL UNIQUE,
  password_hash  CHAR(60) NOT NULL,
  terdaftar_pada TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 3. Tabel jawaban kuesioner
--    - respons berskala likert disimpan sebagai OBJEK JSON (NoSQL-style)
--    - respondent_token: token acak PER SUBMIT, TIDAK diturunkan dari NIM
--      -> jawaban SECARA STRUKTURAL terputus dari identitas mahasiswa
--    - kolom vector_embedding: representasi vektor dari teks kritik/saran
-- ---------------------------------------------------------------------
CREATE TABLE responses (
  id                 BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  template_id        INT UNSIGNED NOT NULL,
  dosen_id           INT UNSIGNED NULL,       -- NULL jika bukan evaluasi dosen
  respondent_token   CHAR(36) NOT NULL,       -- UUID acak, bukan hash dari NIM
  -- Objek JSON jawaban likert, contoh: {"q1":5,"q2":4,"q3":3}
  jawaban            JSON NOT NULL,
  komentar_teks      TEXT NULL,               -- kritik/saran bebas
  -- Vektor hasil "embedding" ringan dari komentar_teks (lihat sentiment.js)
  -- Disimpan JSON array of float agar kompatibel semua versi MySQL.
  -- Pada MySQL 9+ kolom ini bisa diganti tipe VECTOR(N) untuk VEC_COSINE_DISTANCE.
  komentar_vector    JSON NULL,
  sentimen_label      ENUM('positif','netral','negatif') NULL,
  sentimen_kategori   ENUM('fasilitas','dosen','umum') NULL,
  dikirim_pada       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_jawaban_object CHECK (JSON_TYPE(jawaban) = 'OBJECT'),
  CONSTRAINT fk_resp_template FOREIGN KEY (template_id)
    REFERENCES questionnaire_templates(id) ON DELETE CASCADE,
  CONSTRAINT fk_resp_dosen FOREIGN KEY (dosen_id)
    REFERENCES dosen(id) ON DELETE SET NULL,
  INDEX idx_template (template_id),
  INDEX idx_dosen_template (dosen_id, template_id),
  INDEX idx_sentimen (sentimen_label, sentimen_kategori)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 4. Performance Engineering
--    Tabel summary teragregasi (materialized) agar kueri rata-rata nilai
--    dosen per semester TIDAK perlu menghitung ulang seluruh baris
--    responses saat peak traffic (ribuan mahasiswa mengisi bersamaan).
--    Diupdate secara INKREMENTAL (UPSERT) setiap ada submit baru.
-- ---------------------------------------------------------------------
CREATE TABLE dosen_rating_summary (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  dosen_id        INT UNSIGNED NOT NULL,
  template_id     INT UNSIGNED NOT NULL,
  semester        VARCHAR(20) NOT NULL,
  total_respons   INT UNSIGNED NOT NULL DEFAULT 0,
  total_skor      DOUBLE NOT NULL DEFAULT 0,     -- akumulasi total skor
  rata_rata       DOUBLE GENERATED ALWAYS AS (
                     IF(total_respons = 0, 0, total_skor / total_respons)
                   ) STORED,
  diperbarui_pada TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uniq_dosen_template (dosen_id, template_id),
  INDEX idx_semester (semester),
  INDEX idx_rata_rata (rata_rata)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- Contoh insert template (menunjukkan fleksibilitas Array JSON)
-- ---------------------------------------------------------------------
INSERT INTO dosen (nama, prodi) VALUES
  ('Dr. Andi Wijaya, M.Kom', 'Teknik Informatika'),
  ('Siti Rahmawati, M.T.', 'Sistem Informasi');

INSERT INTO questionnaire_templates (kode_template, jenis, semester, judul, pertanyaan) VALUES
(
  'EVDSN-2026-1',
  'evaluasi_dosen',
  'Genap-2026',
  'Evaluasi Kinerja Dosen Semester Genap 2026',
  JSON_ARRAY(
    JSON_OBJECT('id','q1','teks','Dosen menjelaskan materi dengan jelas','tipe','likert','skala',5),
    JSON_OBJECT('id','q2','teks','Dosen tepat waktu dalam mengajar','tipe','likert','skala',5),
    JSON_OBJECT('id','q3','teks','Dosen memberikan umpan balik yang membangun','tipe','likert','skala',5),
    JSON_OBJECT('id','q4','teks','Kritik dan saran untuk dosen','tipe','esai')
  )
),
(
  'FASPRODI-2026-1',
  'kepuasan_fasilitas',
  'Genap-2026',
  'Kepuasan Fasilitas Program Studi',
  JSON_ARRAY(
    JSON_OBJECT('id','q1','teks','Kondisi ruang kelas','tipe','likert','skala',5),
    JSON_OBJECT('id','q2','teks','Ketersediaan laboratorium','tipe','likert','skala',5),
    JSON_OBJECT('id','q3','teks','Kritik dan saran fasilitas','tipe','esai')
  )
);
