const router = require('express').Router();
const { body, query } = require('express-validator');
const validate = require('../middleware/validate');
const requireAuth = require('../middleware/requireAuth');
const ctrl = require('../controllers/responseController');

// NIM TIDAK diambil dari body/query lagi — selalu dari sesi login
// mahasiswa (req.session.user.nim), sehingga NIM yang dipakai untuk
// cek status maupun submit pasti sudah tervalidasi lewat proses login
// (dicocokkan ke tabel `mahasiswa`), tidak bisa direkayasa dari klien.
router.post(
  '/',
  requireAuth(['mahasiswa']),
  [
    body('templateId').isInt(),
    body('dosenId').optional({ nullable: true }).isInt(),
    body('jawaban').isObject(),
    body('komentarTeks').optional({ nullable: true }).isString(),
  ],
  validate,
  ctrl.submitJawaban
);

router.get(
  '/status',
  requireAuth(['mahasiswa']),
  [query('templateId').isInt()],
  validate,
  ctrl.cekStatus
);

module.exports = router;
