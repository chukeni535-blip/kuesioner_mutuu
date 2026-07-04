module.exports = function errorHandler(err, req, res, next) {
  console.error('[ERROR]', err.message);
  const status = err.status || 500;
  res.status(status).json({
    sukses: false,
    pesan: status === 500 ? 'Terjadi kesalahan pada server.' : err.message,
  });
};
