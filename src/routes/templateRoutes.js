const router = require('express').Router();
const { body, param } = require('express-validator');
const validate = require('../middleware/validate');
const requireAuth = require('../middleware/requireAuth');
const ctrl = require('../controllers/templateController');

// Membuat & mengubah template: dosen (menyusun pertanyaan kuesionernya
// sendiri, tidak ada role admin terpisah).
router.post(
  '/',
  requireAuth(['dosen']),
  [
    body('kode_template').isString().notEmpty(),
    body('jenis').isIn(['evaluasi_dosen', 'kepuasan_fasilitas', 'tracer_study']),
    body('semester').isString().notEmpty(),
    body('judul').isString().notEmpty(),
    body('pertanyaan').isArray({ min: 1 }),
  ],
  validate,
  ctrl.buatTemplate
);

router.put(
  '/:id/pertanyaan',
  requireAuth(['dosen']),
  [param('id').isInt(), body('pertanyaan').isArray({ min: 1 })],
  validate,
  ctrl.perbaruiPertanyaan
);

router.delete(
  '/:id',
  requireAuth(['dosen']),
  [param('id').isInt()],
  validate,
  ctrl.hapusTemplate
);

// Membaca template: dosen & mahasiswa (mahasiswa perlu melihat daftar
// kuesioner aktif untuk diisi).
router.get('/:id', requireAuth(['dosen', 'mahasiswa']), [param('id').isInt()], validate, ctrl.getTemplate);
router.get('/', requireAuth(['dosen', 'mahasiswa']), ctrl.listTemplate);

module.exports = router;