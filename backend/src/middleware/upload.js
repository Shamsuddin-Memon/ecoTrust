const path = require('path');
const fs = require('fs');
const multer = require('multer');

const UPLOAD_DIR = path.join(__dirname, '..', '..', 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    // sanitize and cap the original name so the stored path stays < 255 chars
    const safe = file.originalname.replace(/[^a-zA-Z0-9.\-_]/g, '_').slice(-80);
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e6)}-${safe}`);
  },
});

const IMAGE_TYPES = ['image/jpeg', 'image/png'];
const DOC_TYPES = [...IMAGE_TYPES, 'application/pdf', 'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];

const imageUpload = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024, files: 10 },
  fileFilter: (req, file, cb) =>
    IMAGE_TYPES.includes(file.mimetype)
      ? cb(null, true)
      : cb(new Error('Only JPG and PNG images are allowed')),
});

const docUpload = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) =>
    DOC_TYPES.includes(file.mimetype)
      ? cb(null, true)
      : cb(new Error('Allowed document types: PDF, DOC, DOCX, JPG, PNG')),
});

module.exports = { imageUpload, docUpload, UPLOAD_DIR };
