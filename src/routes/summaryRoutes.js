const router = require('express').Router();
const requireAuth = require('../middleware/requireAuth');
const ctrl = require('../controllers/summaryController');

// Semua endpoint di bawah ini HANYA untuk dosen, dan SELALU di-scope ke
// dosen yang sedang login (req.session.user.id) di controller — dosen
// tidak pernah bisa melihat data dosen lain, walau parameter URL diubah.
router.get('/dosen/:dosenId/template/:templateId', requireAuth(['dosen']), ctrl.ratingDosen);
router.get('/sentimen/template/:templateId', requireAuth(['dosen']), ctrl.ringkasanSentimen);
router.get('/sentimen/template/:templateId/kategori/:kategori/negatif', requireAuth(['dosen']), ctrl.keluhanNegatif);
router.get('/sentimen/template/:templateId/cluster', requireAuth(['dosen']), ctrl.clusterKomentar);
router.get('/sentimen/response/:responseId/mirip', requireAuth(['dosen']), ctrl.komentarMirip);

module.exports = router;
