/**
 * VECTOR SEARCH (AI) — deteksi sentimen keluhan fasilitas/dosen.
 *
 * Mengubah teks kritik/saran mahasiswa menjadi VEKTOR numerik memakai
 * MODEL AI (sentence embedding transformer, dijalankan lokal via
 * @huggingface/transformers — bukan lagi feature-hashing matematis),
 * lalu vektor itu dipakai untuk:
 *   1. Cosine similarity antar komentar (cari komentar mirip)
 *   2. Input clustering k-means (lihat sentimentService.clusterKomentar)
 *
 * MODEL: Xenova/paraphrase-multilingual-MiniLM-L12-v2 — model sentence
 * embedding multibahasa (termasuk Bahasa Indonesia), jalan 100% lokal
 * di server Node.js lewat ONNX Runtime. TIDAK butuh API key, TIDAK ada
 * biaya per-request, TIDAK mengirim data mahasiswa ke pihak ketiga.
 * Model (~110MB, terkuantisasi) diunduh SEKALI dari Hugging Face saat
 * pertama kali dipakai, lalu disimpan di cache lokal
 * (node_modules/@huggingface/transformers/.cache) — setelah itu jalan
 * offline sepenuhnya.
 *
 * FALLBACK: kalau proses download/inferensi AI gagal (mis. belum ada
 * koneksi internet sama sekali saat pertama kali dipakai), sistem
 * otomatis jatuh ke feature-hashing (implementasi lama) supaya
 * pengisian kuesioner TETAP bisa jalan tanpa error ke mahasiswa —
 * hanya kualitas pengelompokan komentarnya yang sedikit lebih kasar.
 * Atur lewat .env: SENTIMENT_VECTOR_MODE=ai (default) atau
 * SENTIMENT_VECTOR_MODE=feature_hash (paksa mode lama, skip AI sama sekali).
 */
require('dotenv').config();

const MODEL_ID = 'Xenova/paraphrase-multilingual-MiniLM-L12-v2';
const VECTOR_DIM = 64; // dipakai HANYA oleh fallback feature-hashing di bawah

const LEXICON_POSITIF = [
  'bagus', 'baik', 'jelas', 'ramah', 'membantu', 'memuaskan', 'nyaman',
  'lengkap', 'rapi', 'tepat', 'disiplin', 'menyenangkan', 'mantap',
  'kompeten', 'responsif', 'suka', 'terbaik', 'puas', 'informatif',
];

const LEXICON_NEGATIF = [
  'buruk', 'jelek', 'rusak', 'kotor', 'lambat', 'terlambat', 'sering',
  'tidak', 'kurang', 'susah', 'sulit', 'bau', 'bocor', 'mati', 'error',
  'kecewa', 'membosankan', 'galak', 'cuek', 'jarang', 'kosong', 'panas',
  'sempit', 'gagal', 'komplain', 'keluhan', 'lelet', 'ngambek',
];

const KATA_FASILITAS = [
  'kelas', 'ruang', 'laboratorium', 'lab', 'wifi', 'internet', 'ac',
  'toilet', 'kursi', 'proyektor', 'lcd', 'perpustakaan', 'lift',
  'parkir', 'kantin', 'gedung', 'komputer',
];

const KATA_DOSEN = [
  'dosen', 'mengajar', 'menjelaskan', 'mengoreksi', 'nilai', 'tugas',
  'materi', 'kuliah', 'ajar', 'bimbingan', 'dosbing', 'kelas',
];

function tokenize(text) {
  return (text || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

// =====================================================================
// BAGIAN A — Vektor AI (embedding model, jalur utama)
// =====================================================================
let _embedderPromise = null;
let _embedderGagal = false;

function getEmbedder() {
  if (_embedderPromise) return _embedderPromise;
  _embedderPromise = (async () => {
    // require() di dalam fungsi (bukan top-level) supaya paket besar ini
    // hanya dimuat kalau benar-benar dipakai (SENTIMENT_VECTOR_MODE=ai).
    const { pipeline } = require('@huggingface/transformers');
    console.log(`[AI] Memuat model embedding "${MODEL_ID}" (unduh sekali saja, lalu di-cache lokal)...`);
    const extractor = await pipeline('feature-extraction', MODEL_ID);
    console.log('[AI] Model embedding siap dipakai.');
    return extractor;
  })();
  return _embedderPromise;
}

async function toVectorAI(text) {
  const extractor = await getEmbedder();
  const output = await extractor(text, { pooling: 'mean', normalize: true });
  return Array.from(output.data).map((v) => Number(v.toFixed(6)));
}

/** Dipanggil saat server start supaya submit PERTAMA dari mahasiswa
 * tidak perlu menunggu proses download/loading model (lihat server.js). */
async function prewarmEmbedder() {
  if (process.env.SENTIMENT_VECTOR_MODE === 'feature_hash') return;
  try {
    await getEmbedder();
  } catch (err) {
    _embedderGagal = true;
    console.warn(`[AI] Model embedding gagal dimuat (${err.message}). Sistem otomatis memakai mode feature-hashing sebagai fallback.`);
  }
}

// =====================================================================
// BAGIAN B — Vektor feature-hashing (fallback, tanpa AI, selalu jalan)
// =====================================================================
function simpleHash(token) {
  let h = 0;
  for (let i = 0; i < token.length; i++) {
    h = (h * 31 + token.charCodeAt(i)) >>> 0;
  }
  return h % VECTOR_DIM;
}

function toVectorFeatureHash(text) {
  const vector = new Array(VECTOR_DIM).fill(0);
  const tokens = tokenize(text);
  tokens.forEach((tok) => {
    vector[simpleHash(tok)] += 1;
  });
  const norm = Math.sqrt(vector.reduce((s, v) => s + v * v, 0)) || 1;
  return vector.map((v) => Number((v / norm).toFixed(6)));
}

// =====================================================================
// Vektor utama — coba AI dulu, fallback otomatis kalau gagal
// =====================================================================
async function toVector(text) {
  const mode = process.env.SENTIMENT_VECTOR_MODE || 'ai';
  if (mode === 'feature_hash' || _embedderGagal) {
    return toVectorFeatureHash(text);
  }
  try {
    return await toVectorAI(text);
  } catch (err) {
    _embedderGagal = true;
    console.warn(`[AI] Gagal membuat embedding (${err.message}), memakai fallback feature-hashing.`);
    return toVectorFeatureHash(text);
  }
}

function cosineSimilarity(a, b) {
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return dot; // vektor sudah dinormalisasi -> dot product = cosine similarity
}

function detectSentiment(text) {
  const tokens = tokenize(text);
  let skorPos = 0;
  let skorNeg = 0;
  tokens.forEach((tok) => {
    if (LEXICON_POSITIF.includes(tok)) skorPos += 1;
    if (LEXICON_NEGATIF.includes(tok)) skorNeg += 1;
  });
  if (skorPos === 0 && skorNeg === 0) return 'netral';
  return skorPos > skorNeg ? 'positif' : skorPos < skorNeg ? 'negatif' : 'netral';
}

function detectKategori(text) {
  const tokens = tokenize(text);
  const hitFasilitas = tokens.filter((t) => KATA_FASILITAS.includes(t)).length;
  const hitDosen = tokens.filter((t) => KATA_DOSEN.includes(t)).length;
  if (hitFasilitas === 0 && hitDosen === 0) return 'umum';
  return hitFasilitas >= hitDosen ? 'fasilitas' : 'dosen';
}

/**
 * Fungsi utama dipanggil saat submit kuesioner: mengubah komentar teks
 * menjadi vektor (AI) + label sentimen + kategori, sehingga data siap
 * dikelompokkan otomatis (clustering) tanpa campur tangan manual admin
 * membaca satu-per-satu.
 */
async function analyzeComment(text) {
  if (!text || !text.trim()) {
    return { vector: null, sentimen: null, kategori: null };
  }
  return {
    vector: await toVector(text),
    sentimen: detectSentiment(text),
    kategori: detectKategori(text),
  };
}

module.exports = {
  toVector, toVectorAI, toVectorFeatureHash, cosineSimilarity,
  analyzeComment, prewarmEmbedder, VECTOR_DIM,
};
