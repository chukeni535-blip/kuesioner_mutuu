# Kuesioner ISB — Sistem Pengelola Evaluasi Mutu & Kuesioner Dinamis (Kasus 4)

Node.js (Express) + MySQL. Mengelola kuesioner evaluasi kinerja dosen,
kepuasan fasilitas prodi, dan tracer study alumni. Ada 2 role login:
**dosen** dan **mahasiswa**. Tidak ada role admin terpisah — dosen yang
login berperan ganda sebagai pengelola sistem (kelola dosen & template).

## Pemetaan Fitur ke Soal

| Poin soal | Implementasi |
|---|---|
| **NoSQL JSON** — template pertanyaan (Array JSON) & respons (Objek JSON likert) | `database/schema.sql` kolom `pertanyaan` (JSON array) & `jawaban` (JSON object). Service: `src/services/templateService.js` |
| **Vector Search (AI)** — teks kritik/saran jadi vektor via model AI, dikelompokkan otomatis untuk deteksi sentimen | `src/utils/sentiment.js` (model embedding `Xenova/paraphrase-multilingual-MiniLM-L12-v2` via `@huggingface/transformers`, jalan lokal), `src/services/sentimentService.js` (cosine similarity + k-means), `scripts/clusterComments.js` (batch job, fungsi sama) |
| **Performance Engineering** — optimasi kueri agregasi saat peak traffic | Tabel `dosen_rating_summary` (materialized, UPSERT incremental) + `src/config/db.js` (connection pool) + `src/services/summaryService.js` (cache) + `src/middleware/rateLimiter.js` |
| **Keamanan & UU PDP (Mutlak)** — anonimisasi via SHA2, status "sudah mengisi" terpisah dari jawaban | `src/utils/hash.js` (SHA-256 NIM+salt) + tabel `submission_tracker` (hash saja) vs tabel `responses` (token acak UUID, tanpa NIM) |

## Sistem Login (registrasi wajib sebelum masuk)

Dua role, dua cara masuk:

| Role | Registrasi | Login | Catatan |
|---|---|---|---|
| **Mahasiswa** | Nama + Program Studi + NIM | Nama + NIM | NIM dipakai sebagai password (disimpan sebagai hash bcrypt, bukan teks polos) |
| **Dosen** | Nama + Program Studi + NIDN | Nama + NIDN | NIDN dipakai sebagai password (hash bcrypt) |

Data login ini terpisah total dari anonimisasi jawaban kuesioner: tabel
`mahasiswa` (nama+NIM) hanya dipakai untuk proses masuk, sementara tabel
`responses` (jawaban kuesioner) tetap tidak pernah menyimpan NIM/nama —
prinsip UU PDP di soal tidak berubah.

Bagaimana NIM "dijaga ketat": setelah mahasiswa login, NIM tidak pernah
diketik ulang di form manapun — sistem selalu memakai NIM dari sesi login
(sudah pasti cocok dengan tabel `mahasiswa`, karena itulah syarat lolos
login). Endpoint submit kuesioner (`POST /api/responses`) dan cek status
(`GET /api/responses/status`) menolak (401) permintaan dari siapa pun yang
belum login sebagai mahasiswa, dan selalu mengambil NIM dari sesi
(`req.session.user.nim`) bukan dari input klien, sehingga tidak bisa
direkayasa dari luar.

Hak akses tiap halaman (ditegakkan di server, bukan cuma disembunyikan di
tampilan):

| Halaman | Dosen | Mahasiswa |
|---|---|---|
| Isi Kuesioner | tidak | ya |
| Kelola Dosen | ya (tambah/lihat/ubah/hapus data referensi dosen) | tidak (mahasiswa hanya butuh daftar dosen untuk memilih di form kuesioner, dapat lewat endpoint yang sama) |
| Kelola Template | ya | tidak |
| Dashboard Nilai | ya, HANYA data diri sendiri | tidak |
| Analisis Sentimen | ya, HANYA data diri sendiri | tidak |

Dashboard Nilai SELALU dipaksa ke data dosen yang sedang login
(`req.session.user.id` di `summaryController.js`, tidak pernah percaya
`dosenId` dari parameter URL/klien) — satu dosen tidak akan pernah bisa
melihat nilai milik dosen lain, walau URL diubah manual. Analisis Sentimen
juga begitu untuk komentar yang ditujukan ke dosen tertentu, TAPI tetap
menampilkan komentar umum (fasilitas/tracer study yang tidak ditujukan ke
dosen manapun) agar semua dosen tetap bisa memantau ruang lingkup fasilitas
& tracer study — bukan komentar milik dosen lain. Fitur "rekap semua dosen
dalam satu semester" (yang sebelumnya untuk admin) sudah dihapus karena
bertentangan dengan prinsip "data pribadi dosen tidak bisa dilihat siapa
pun kecuali diri sendiri".

## Struktur Proyek

```
kuesioner-system/
├── database/
│   ├── schema.sql               # skema MySQL lengkap (install baru)
│   └── migration_login.sql      # ALTER TABLE untuk install lama (opsional)
├── src/
│   ├── config/db.js              # connection pool MySQL
│   ├── utils/
│   │   ├── hash.js                # SHA2 hashing anonimisasi (UU PDP)
│   │   └── sentiment.js           # vectorizer + lexicon sentimen ID
│   ├── services/
│   │   ├── authService.js         # registrasi & login 2 role (bcrypt)
│   │   ├── templateService.js     # CRUD template JSON dinamis
│   │   ├── responseService.js     # submit jawaban (transaksi ACID)
│   │   ├── dosenService.js        # data referensi dosen
│   │   ├── summaryService.js      # agregasi + cache
│   │   └── sentimentService.js    # ringkasan & similarity search
│   ├── controllers/                # HTTP handler tiap service
│   ├── routes/                     # definisi endpoint REST
│   ├── middleware/
│   │   ├── requireAuth.js          # proteksi role per-route
│   │   ├── validate.js
│   │   ├── errorHandler.js
│   │   └── rateLimiter.js         # mitigasi peak traffic
│   ├── app.js
│   └── server.js
├── public/                         # tampilan web (SPA HTML/CSS/JS)
├── scripts/
│   ├── clusterComments.js         # k-means clustering komentar
│   └── loadTestPeakTraffic.js     # simulasi ribuan submit paralel
├── package.json
└── .env.example
```

## Instalasi

```bash
cd kuesioner-system
npm install
cp .env.example .env
```

Edit `.env`, isi semua ini:
- `DB_USER` / `DB_PASSWORD` — kredensial MySQL kamu.
- `NIM_HASH_SALT` — string acak rahasia (untuk anonimisasi submission_tracker).
- `SESSION_SECRET` — string acak rahasia lain (untuk cookie sesi login).

```bash
mysql -u root -p < database/schema.sql
npm start
```

Kalau kamu sebelumnya sudah pernah import `schema.sql` versi lama (sebelum
fitur login ada), jalankan `database/migration_login.sql` saja, tidak perlu
drop database.

Buka `http://localhost:3000`, halaman pertama yang muncul adalah Masuk /
Daftar. Dosen dan mahasiswa harus Daftar dulu sebelum bisa Masuk (tidak ada
akun bawaan/admin).

## Alur Pemakaian Singkat

1. Dosen daftar (nama + prodi + NIDN), lalu masuk. Menu Kelola Dosen: bisa
   menambahkan dosen lain sebagai data referensi (nama + prodi saja, belum
   tentu sudah punya akun). Kalau dosen lain itu nanti mendaftar dengan
   nama yang sama persis, akun barunya otomatis "mengklaim" data referensi
   tadi. Menu Kelola Template: buat template kuesioner. Dashboard Nilai dan
   Analisis Sentimen otomatis menampilkan HANYA data milik dosen yang
   sedang login.
2. Mahasiswa daftar (nama + prodi + NIM), masuk, menu Isi Kuesioner: pilih
   kuesioner aktif, pilih dosen (kalau jenisnya evaluasi dosen), isi
   jawaban, kirim. NIM tidak pernah diketik ulang saat mengisi, diambil
   otomatis dari sesi login.

## Tampilan Web (Frontend)

Folder `public/` berisi tampilan web (SPA, HTML/CSS/JS murni tanpa build
step) yang otomatis ikut ter-serve oleh server Express yang sama di
`http://localhost:3000`, tidak perlu server terpisah, tidak ada masalah
CORS, cookie sesi login jalan otomatis karena semua same-origin.

Struktur `public/`:
```
public/
├── index.html         # shell SPA (topbar dinamis + auth gate + 6 tampilan)
├── css/styles.css      # design tokens & seluruh gaya visual
└── js/
    ├── api.js           # lapisan fetch ke seluruh endpoint REST
    └── app.js            # auth gate, routing per-role, render tiap tampilan
```

## Contoh Pemakaian API

Semua endpoint di bawah `/api/templates`, `/api/responses`, `/api/summary`,
`/api/dosen` sekarang mensyaratkan cookie sesi login (`requireAuth`). Contoh
di bawah memakai `-c`/`-b cookies.txt` curl untuk menyimpan/mengirim cookie
sesi.

### 1. Registrasi & login
```bash
curl -X POST http://localhost:3000/api/auth/register/mahasiswa \
  -H "Content-Type: application/json" \
  -d '{"nama":"Budi Santoso","prodi":"Teknik Informatika","nim":"2201234567"}'

curl -c cookies.txt -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"role":"mahasiswa","nama":"Budi Santoso","nim":"2201234567"}'
```

### 2. Buat template kuesioner (JSON dinamis, bisa beda tiap semester)
```bash
curl -b cookies.txt -X POST http://localhost:3000/api/templates \
  -H "Content-Type: application/json" \
  -d '{
    "kode_template": "EVDSN-2026-2",
    "jenis": "evaluasi_dosen",
    "semester": "Ganjil-2026",
    "judul": "Evaluasi Dosen Semester Ganjil 2026",
    "pertanyaan": [
      {"id":"q1","teks":"Penguasaan materi","tipe":"likert","skala":5},
      {"id":"q2","teks":"Kritik dan saran","tipe":"esai"}
    ]
  }'
```
(perlu login sebagai dosen)

### 3. Cek status "sudah mengisi" (NIM dari sesi, bukan parameter)
```bash
curl -b cookies.txt "http://localhost:3000/api/responses/status?templateId=1"
```

### 4. Submit jawaban (NIM dari sesi, jawaban anonim via token acak)
```bash
curl -b cookies.txt -X POST http://localhost:3000/api/responses \
  -H "Content-Type: application/json" \
  -d '{
    "templateId": 1,
    "dosenId": 1,
    "jawaban": {"q1": 5, "q2": 4, "q3": 5},
    "komentarTeks": "Wifi di ruang kelas sering lambat dan AC mati"
  }'
```

### 5. Lihat rata-rata nilai dosen (dari summary table + cache)
```bash
curl -b cookies.txt http://localhost:3000/api/summary/dosen/1/template/1
```
(hasilnya SELALU data dosen yang login, apa pun angka `:dosenId` di URL)

### 6. Ringkasan sentimen keluhan
```bash
curl -b cookies.txt http://localhost:3000/api/summary/sentimen/template/1
curl -b cookies.txt http://localhost:3000/api/summary/sentimen/template/1/kategori/fasilitas/negatif
```

### 7. Kelompokkan komentar otomatis (vector search, langsung dari API)
```bash
curl -b cookies.txt "http://localhost:3000/api/summary/sentimen/template/1/cluster?k=3"
```

### 8. Clustering komentar via batch job (alternatif lewat terminal)
```bash
npm run cluster-comments -- --templateId=1 --k=3
```

### 9. Simulasi peak traffic (ribuan submit paralel)
```bash
npm run load-test -- --n=1000 --templateId=1 --dosenId=1
```

## Catatan Desain Keamanan (UU PDP)

- `submission_tracker.nim_hash` = `SHA2(NIM + SALT_RAHASIA, 256)`. Hash satu arah,
  tidak bisa dibalik ke NIM asli, hanya dipakai untuk cek sudah/belum mengisi.
- `responses.respondent_token` = UUID v4 acak, di-generate baru setiap submit,
  tidak diturunkan dari NIM sama sekali, bukan sekadar disembunyikan, tapi
  secara struktur database memang tidak ada kolom yang menghubungkan jawaban
  ke identitas mahasiswa.
- Kedua insert (`submission_tracker` & `responses`) dan update summary
  dibungkus dalam satu transaksi MySQL agar konsisten walau terjadi
  ribuan submit bersamaan.
- `NIM_HASH_SALT` wajib disimpan sebagai secret (env var), tidak pernah
  di-commit ke repository.
- Password login (NIM/NIDN) disimpan sebagai hash bcrypt di tabel
  `mahasiswa`/`dosen`, bukan teks polos. Ini tabel berbeda dari
  `submission_tracker`/`responses` di atas, dan memang perlu tahu identitas
  (karena itu tujuan login), tapi tidak pernah dipertukarkan dengan tabel
  jawaban kuesioner yang anonim.

## Catatan Performance Engineering

- Materialized aggregation: `dosen_rating_summary` di-UPSERT setiap
  submit (`ON DUPLICATE KEY UPDATE total_respons = total_respons + 1, ...`),
  sehingga endpoint baca rata-rata nilai dosen adalah O(1) lookup,
  bukan `AVG()` di atas jutaan baris `responses`.
- Connection pooling (`mysql2` pool, `connectionLimit` dari `.env`)
  mencegah exhaustion koneksi saat ribuan request bersamaan.
- In-memory cache (TTL pendek, `node-cache`) di depan query summary
  untuk menyerap burst read yang identik.
- Rate limiting per IP sebagai lapisan pertahanan tambahan.
- Skrip `loadTestPeakTraffic.js` disediakan untuk membuktikan throughput.

## Catatan Vector Search / AI

- **Sekarang pakai model AI sungguhan** (bukan lagi feature-hashing
  matematis): `src/utils/sentiment.js` memanggil model *sentence
  embedding* `Xenova/paraphrase-multilingual-MiniLM-L12-v2` lewat
  paket `@huggingface/transformers`, dijalankan **100% lokal** di
  server Node.js (ONNX Runtime) — tidak ada API key, tidak ada biaya
  per-request, tidak ada data mahasiswa yang dikirim ke pihak ketiga.
- Model mendukung Bahasa Indonesia (multibahasa), diunduh otomatis
  **sekali saja** (~110MB, terkuantisasi) saat pertama kali dipakai,
  lalu disimpan di cache lokal — setelah itu jalan offline sepenuhnya.
- Server "memanaskan" (prewarm) model ini saat `npm start` di latar
  belakang (lihat `src/server.js`), supaya submit pertama dari
  mahasiswa tidak perlu menunggu proses loading model.
- **Fallback otomatis**: kalau proses unduh/inferensi AI gagal (mis.
  belum ada koneksi internet sama sekali saat pertama kali dipakai),
  sistem otomatis beralih ke feature-hashing (implementasi lama) TANPA
  membuat pengisian kuesioner error — hanya kualitas pengelompokan
  komentarnya jadi sedikit lebih kasar. Bisa dipaksa lewat `.env`:
  `SENTIMENT_VECTOR_MODE=ai` (default) atau `SENTIMENT_VECTOR_MODE=feature_hash`.
- Dimensi vektor mengikuti keluaran model (384 dimensi untuk AI, 64
  dimensi untuk fallback) — disimpan di kolom JSON `komentar_vector`
  yang sama, cosine similarity & clustering k-means (di
  `sentimentService.js`) sudah dimensi-agnostik jadi tidak perlu
  perubahan apa pun di situ.
- Untuk migrasi ke tipe `VECTOR(N)` native MySQL 9+/MariaDB 11.7+ (lihat
  `database/skrip_lengkap_kasus4.sql` Bagian 3), tinggal ganti angka
  384 sebagai dimensi kolom dan pindahkan perhitungan jarak ke
  `VEC_DISTANCE_COSINE()` native SQL.
- **Clustering k-means terhubung ke UI**: tombol "Kelompokkan Komentar"
  di halaman Analisis Sentimen memanggil `GET
  /api/summary/sentimen/template/:templateId/cluster?k=3`, yang menjalankan
  k-means di atas cosine similarity secara on-demand (bukan cuma lewat
  terminal). `scripts/clusterComments.js` (untuk cron/batch job) dan
  endpoint ini memakai fungsi yang SAMA
  (`sentimentService.clusterKomentar`/`kmeansCosine`) — satu sumber
  logika, hasilnya selalu konsisten baik dipicu dari UI maupun terjadwal.
- Privasi clustering mengikuti aturan yang sama dengan fitur sentimen
  lain: dosen hanya bisa mengelompokkan komentar miliknya sendiri +
  komentar umum (fasilitas/tracer study), tidak pernah komentar dosen lain.

### PENTING — sebelum `npm start` pertama kali
`npm install` sekarang akan mengunduh paket `@huggingface/transformers`
(termasuk ONNX Runtime, beberapa ratus MB). Kalau instalasinya gagal
karena koneksi internet lambat/terbatas, sistem TETAP bisa dipakai —
set `SENTIMENT_VECTOR_MODE=feature_hash` di `.env` untuk melewati
seluruh proses AI, sistem akan otomatis pakai mode lama tanpa perlu
paket ini terpasang sempurna.
