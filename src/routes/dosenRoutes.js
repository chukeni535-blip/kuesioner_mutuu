const router = require('express').Router();
const { body, param } = require('express-validator');
const validate = require('../middleware/validate');
const requireAuth = require('../middleware/requireAuth');
const ctrl = require('../controllers/dosenController');

// Lihat daftar dosen: dosen (untuk kelola) & mahasiswa (untuk memilih
// dosen di form Isi Kuesioner) — siapa saja yang sudah login.
router.get('/', requireAuth(['dosen', 'mahasiswa']), ctrl.listDosen);

// Tambah/ubah/hapus data dosen: dosen (tidak ada role admin terpisah).
router.post(
  '/',
  requireAuth(['dosen']),
  [body('nama').isString().trim().notEmpty(), body('prodi').isString().trim().notEmpty()],
  validate,
  ctrl.buatDosen
);

router.put(
  '/:id',
  requireAuth(['dosen']),
  [param('id').isInt(), body('nama').isString().trim().notEmpty(), body('prodi').isString().trim().notEmpty()],
  validate,
  ctrl.perbaruiDosen
);

router.delete('/:id', requireAuth(['dosen']), [param('id').isInt()], validate, ctrl.hapusDosen);

module.exports = router;
