import multer from 'multer';

const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB per image
const MAX_NOTE_IMAGES_TOTAL_BYTES = 15 * 1024 * 1024; // 15 MB total per note upload
const MAX_AUDIO_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const ALLOWED_AUDIO_MIME_TYPES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/x-m4a',
  'audio/m4a',
  'audio/mpeg',
  'audio/mp3',
  'audio/ogg',
  'audio/wav',
  'audio/x-wav',
  'video/webm', // Some browsers emit video/webm for WebM audio recordings
]);

const getBaseMimeType = (mimeType = '') => mimeType.split(';')[0].trim().toLowerCase();

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_SIZE_BYTES,
  },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_IMAGE_MIME_TYPES.has(getBaseMimeType(file.mimetype))) {
      cb(null, true);
    } else {
      cb(new Error('Only JPEG, PNG, WebP, and GIF images are allowed.'));
    }
  },
});

const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_AUDIO_SIZE_BYTES,
  },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_AUDIO_MIME_TYPES.has(getBaseMimeType(file.mimetype))) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported audio format. Please record WebM, MP4, OGG, MP3, or WAV audio.'));
    }
  },
});

const handleMulterError = (err, res, maxLabel = '5 MB') => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ message: `File must be ${maxLabel} or smaller.` });
    }
    if (err.code === 'LIMIT_UNEXPECTED_FILE' || err.code === 'LIMIT_FILE_COUNT') {
      return res.status(400).json({ message: 'Too many files uploaded.' });
    }
    return res.status(400).json({ message: err.message });
  }
  return res.status(400).json({ message: err.message || 'Invalid file upload.' });
};

export const uploadSingleImage = (fieldName) => (req, res, next) => {
  imageUpload.single(fieldName)(req, res, (err) => {
    if (err) return handleMulterError(err, res, '5 MB');
    return next();
  });
};

export const uploadMultipleImages = (fieldName, maxCount = 5) => (req, res, next) => {
  imageUpload.array(fieldName, maxCount)(req, res, (err) => {
    if (err) return handleMulterError(err, res, '5 MB');

    const files = Array.isArray(req.files) ? req.files : [];
    const totalBytes = files.reduce((sum, file) => sum + (file.size || 0), 0);
    if (totalBytes > MAX_NOTE_IMAGES_TOTAL_BYTES) {
      return res.status(400).json({
        message: 'Total image attachments must be 15 MB or smaller per upload.',
      });
    }

    return next();
  });
};

export const uploadSingleAudio = (fieldName) => (req, res, next) => {
  audioUpload.single(fieldName)(req, res, (err) => {
    if (err) return handleMulterError(err, res, '15 MB');
    return next();
  });
};
