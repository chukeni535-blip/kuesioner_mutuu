const summaryService = require('../services/summaryService');
const sentimentService = require('../services/sentimentService');

// Semua fungsi di bawah ini SELALU memakai req.session.user.id sebagai
// dosenId — tidak pernah percaya parameter dari URL/klien. Ini yang
// membuat data nilai & sentimen tiap dosen tidak bisa dilihat dosen lain.

async function ratingDosen(req, res, next) {
  try {
    const { templateId } = req.params;
    const dosenId = req.session.user.id;
    const data = await summaryService.getRataRataDosen(dosenId, templateId);
    res.json({ sukses: true, data });
  } catch (err) { next(err); }
}

async function ringkasanSentimen(req, res, next) {
  try {
    const { templateId } = req.params;
    const dosenId = req.session.user.id;
    const data = await sentimentService.ringkasanSentimen(templateId, dosenId);
    res.json({ sukses: true, data });
  } catch (err) { next(err); }
}

async function keluhanNegatif(req, res, next) {
  try {
    const { templateId, kategori } = req.params;
    const dosenId = req.session.user.id;
    const data = await sentimentService.keluhanNegatif(templateId, kategori, dosenId);
    res.json({ sukses: true, data });
  } catch (err) { next(err); }
}

async function clusterKomentar(req, res, next) {
  try {
    const { templateId } = req.params;
    const k = Math.max(2, Math.min(8, Number(req.query.k) || 3));
    const dosenId = req.session.user.id;
    const data = await sentimentService.clusterKomentar(templateId, k, dosenId);
    res.json({ sukses: true, data });
  } catch (err) { next(err); }
}

async function komentarMirip(req, res, next) {
  try {
    const { responseId } = req.params;
    const data = await sentimentService.cariKomentarMirip(responseId);
    res.json({ sukses: true, data });
  } catch (err) { next(err); }
}

module.exports = { ratingDosen, ringkasanSentimen, keluhanNegatif, clusterKomentar, komentarMirip };
