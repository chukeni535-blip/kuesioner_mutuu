const router = require('express').Router();
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const ctrl = require('../controllers/authController');

router.post(
  '/register/mahasiswa',
  [
    body('nama').isString().trim().notEmpty(),
    body('prodi').isString().trim().notEmpty(),
    body('nim').isString().trim().notEmpty(),
  ],
  validate,
  ctrl.registerMahasiswa
);

router.post(
  '/register/dosen',
  [
    body('nama').isString().trim().notEmpty(),
    body('prodi').isString().trim().notEmpty(),
    body('nidn').isString().trim().notEmpty(),
  ],
  validate,
  ctrl.registerDosen
);

router.post('/login', [body('role').isIn(['dosen', 'mahasiswa'])], validate, ctrl.login);
router.post('/logout', ctrl.logout);
router.get('/me', ctrl.me);

module.exports = router;
