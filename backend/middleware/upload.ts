import multer from 'multer';

const MAX_PDF_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export const pdfUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_PDF_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const isPdfMime = file.mimetype === 'application/pdf' || file.mimetype === 'application/x-pdf';
    const isPdfExt = file.originalname.toLowerCase().endsWith('.pdf');
    if (!isPdfMime && !isPdfExt) {
      cb(new Error('Only PDF files (.pdf) are allowed.'));
      return;
    }
    cb(null, true);
  },
});
