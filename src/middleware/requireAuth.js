/**
 * Menjaga ketat akses data: setiap route yang dibungkus middleware ini
 * WAJIB ada sesi login yang valid, dan (jika roles diisi) role sesi
 * harus termasuk dalam daftar yang diizinkan.
 */
module.exports = function requireAuth(roles) {
  const allowed = roles ? (Array.isArray(roles) ? roles : [roles]) : null;
  return (req, res, next) => {
    if (!req.session || !req.session.user) {
      return res.status(401).json({ sukses: false, pesan: 'Silakan masuk (login) terlebih dahulu.' });
    }
    if (allowed && !allowed.includes(req.session.user.role)) {
      return res.status(403).json({ sukses: false, pesan: 'Kamu tidak punya akses ke fitur ini.' });
    }
    next();
  };
};
