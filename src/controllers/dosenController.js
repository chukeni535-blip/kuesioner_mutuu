const dosenService = require('../services/dosenService');

async function listDosen(req, res, next) {
  try {
    const data = await dosenService.listDosen();
    res.json({ sukses: true, data });
  } catch (err) { next(err); }
}

async function buatDosen(req, res, next) {
  try {
    const { nama, prodi } = req.body;
    const data = await dosenService.buatDosen({ nama, prodi });
    res.status(201).json({ sukses: true, data });
  } catch (err) { next(err); }
}

async function perbaruiDosen(req, res, next) {
  try {
    const { nama, prodi } = req.body;
    const data = await dosenService.perbaruiDosen(req.params.id, { nama, prodi });
    res.json({ sukses: true, data });
  } catch (err) { next(err); }
}

async function hapusDosen(req, res, next) {
  try {
    await dosenService.hapusDosen(req.params.id);
    res.json({ sukses: true, data: null });
  } catch (err) { next(err); }
}

module.exports = { listDosen, buatDosen, perbaruiDosen, hapusDosen };
