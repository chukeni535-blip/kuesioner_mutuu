-- ================= SEBELUM OPTIMASI =================
SELECT '=== QUERY 1 SEBELUM (rata-rata nilai dosen, tanpa summary table) ===' AS info;
ANALYZE FORMAT=JSON
SELECT 
    d.nama,
    r.template_id,
    AVG(JSON_EXTRACT(r.jawaban, '$.q1')) AS rata_q1
FROM responses r
JOIN dosen d ON d.id = r.dosen_id
WHERE r.template_id = 1
GROUP BY d.id, r.template_id;

SELECT '=== QUERY 2 SEBELUM (cek submission tanpa index) ===' AS info;
ANALYZE FORMAT=JSON
SELECT * FROM submission_tracker
WHERE nim_hash = SHA2('2400504020', 256)
  AND template_id = 2;

-- ================= SESUDAH OPTIMASI =================
SELECT '=== QUERY 1 SESUDAH (pakai dosen_rating_summary) ===' AS info;
ANALYZE FORMAT=JSON
SELECT 
    d.nama,
    s.template_id,
    s.rata_rata
FROM dosen_rating_summary s
JOIN dosen d ON d.id = s.dosen_id
WHERE s.template_id = 1;

SELECT '=== QUERY 2 SESUDAH (pakai composite index uniq_nim_template) ===' AS info;
ANALYZE FORMAT=JSON
SELECT sudah_isi FROM submission_tracker
WHERE nim_hash = SHA2('2400504020', 256)
  AND template_id = 2
LIMIT 1;