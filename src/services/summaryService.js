const NodeCache = require('node-cache');
const { pool } = require('../config/db');
require('dotenv').config();

/**
 * PERFORMANCE ENGINEERING (peak traffic — ribuan mahasiswa serentak):
 *
 * Strategi berlapis:
 *  1. Tabel `dosen_rating_summary` sudah ter-agregasi (materialized),
 *     diupdate incremental saat submit (lihat responseService.js) —
 *     jadi endpoint baca TIDAK PERNAH menjalankan AVG()/GROUP BY
 *     di atas jutaan baris `responses` secara real-time.
 *  2. In-memory cache (TTL pendek) di depan query summary, supaya
 *     ribuan request GET rating dosen yang sama tidak membebani MySQL.
 *  3. Query memakai index (dosen_id, template_id) & (semester) yang
 *     sudah didefinisikan di schema.sql.
 */
const cache = new NodeCache({
  stdTTL: parseInt(process.env.SUMMARY_CACHE_TTL || '30', 10),
  checkperiod: 10,
});

function cacheKey(dosenId, templateId) {
  return `rating:${dosenId}:${templateId}`;
}

async function getRataRataDosen(dosenId, templateId) {
  const key = cacheKey(dosenId, templateId);
  const cached = cache.get(key);
  if (cached) return { ...cached, sumber: 'cache' };

  const [rows] = await pool.query(
    `SELECT dosen_id, template_id, semester, total_respons, rata_rata
       FROM dosen_rating_summary
      WHERE dosen_id = :dosenId AND template_id = :templateId
      LIMIT 1`,
    { dosenId, templateId }
  );
  const data = rows[0] || {
    dosen_id: dosenId, template_id: templateId,
    total_respons: 0, rata_rata: 0,
  };
  cache.set(key, data);
  return { ...data, sumber: 'db' };
}

function invalidateSummaryCache(dosenId, templateId) {
  cache.del(cacheKey(dosenId, templateId));
}

module.exports = { getRataRataDosen, invalidateSummaryCache };
