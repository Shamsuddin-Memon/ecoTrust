function notFound(req, res) {
  res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  console.error(err);
  // Multer upload errors and validation failures are client errors, not 500s.
  const isUploadError =
    err.name === 'MulterError' ||
    /^(Only |Allowed )/.test(err.message || '');
  const status =
    err.statusCode ||
    (err.name === 'ValidationError' || isUploadError ? 400 : 500);
  res.status(status).json({ message: err.message || 'Internal server error' });
}

module.exports = { notFound, errorHandler };
