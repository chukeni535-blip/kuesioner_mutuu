const responseService = require('../services/responseService');

async function submitJawaban(req, res, next) {
  try {
    const { templateId, dosenId, jawaban, komentarTeks } = req.body;
    const nim = req.session.user.nim; // dari sesi login, bukan input klien
    const hasil = await responseService.submitJawaban({
      nim, templateId, dosenId, jawaban, komentarTeks,
    });
    // Respons TIDAK menyertakan nim atau nim_hash — hanya token acak.
    res.status(201).json({ sukses: true, data: hasil });
  } catch (err) { next(err); }
}

async function cekStatus(req, res, next) {
  try {
    const { templateId } = req.query;
    const nim = req.session.user.nim; // dari sesi login, bukan input klien
    if (!templateId) {
      return res.status(400).json({ sukses: false, pesan: 'templateId wajib diisi.' });
    }
    const sudah = await responseService.sudahMengisi(nim, templateId);
    res.json({ sukses: true, data: { sudahMengisi: sudah } });
  } catch (err) { next(err); }
}

module.exports = { submitJawaban, cekStatus };
