const templateService = require('../services/templateService');

async function buatTemplate(req, res, next) {
  try {
    // dosen_id diambil dari sesi login (bukan dari body request) supaya
    // dosen tidak bisa membuat kuesioner atas nama dosen lain.
    const dosen_id = req.session.user.id;
    const template = await templateService.buatTemplate({ ...req.body, dosen_id });
    res.status(201).json({ sukses: true, data: template });
  } catch (err) { next(err); }
}

async function perbaruiPertanyaan(req, res, next) {
  try {
    const { id } = req.params;
    const { pertanyaan } = req.body;
    const template = await templateService.perbaruiPertanyaan(id, pertanyaan);
    res.json({ sukses: true, data: template });
  } catch (err) { next(err); }
}

async function getTemplate(req, res, next) {
  try {
    const template = await templateService.getTemplateById(req.params.id);
    if (!template) return res.status(404).json({ sukses: false, pesan: 'Template tidak ditemukan.' });
    res.json({ sukses: true, data: template });
  } catch (err) { next(err); }
}

async function listTemplate(req, res, next) {
  try {
    const { jenis, semester, aktif, dosenId } = req.query;
    const data = await templateService.listTemplate({
      jenis, semester, dosenId,
      aktif: aktif === undefined ? undefined : aktif === 'true',
    });
    res.json({ sukses: true, data });
  } catch (err) { next(err); }
}

async function hapusTemplate(req, res, next) {
  try {
    await templateService.hapusTemplate(req.params.id);
    res.json({ sukses: true, data: null });
  } catch (err) { next(err); }
}

module.exports = { buatTemplate, perbaruiPertanyaan, getTemplate, listTemplate, hapusTemplate };