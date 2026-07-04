const authService = require('../services/authService');

async function registerMahasiswa(req, res, next) {
  try {
    await authService.registerMahasiswa(req.body);
    res.status(201).json({ sukses: true, data: { pesan: 'Registrasi berhasil. Silakan masuk.' } });
  } catch (err) { next(err); }
}

async function registerDosen(req, res, next) {
  try {
    await authService.registerDosen(req.body);
    res.status(201).json({ sukses: true, data: { pesan: 'Registrasi berhasil. Silakan masuk.' } });
  } catch (err) { next(err); }
}

async function login(req, res, next) {
  try {
    const { role } = req.body;
    let user;
    if (role === 'mahasiswa') user = await authService.loginMahasiswa(req.body);
    else if (role === 'dosen') user = await authService.loginDosen(req.body);
    else {
      const err = new Error('Role tidak dikenali.');
      err.status = 400; throw err;
    }
    req.session.user = user;
    res.json({ sukses: true, data: user });
  } catch (err) { next(err); }
}

function logout(req, res) {
  req.session.destroy(() => {
    res.clearCookie('connect.sid');
    res.json({ sukses: true, data: null });
  });
}

function me(req, res) {
  if (!req.session.user) return res.status(401).json({ sukses: false, pesan: 'Belum masuk.' });
  res.json({ sukses: true, data: req.session.user });
}

module.exports = { registerMahasiswa, registerDosen, login, logout, me };
