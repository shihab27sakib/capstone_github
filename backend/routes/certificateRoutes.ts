import { Router } from 'express';
import {
  issueCertificate,
  listCertificates,
  getCertificateById,
  verifyUploadedPdf,
  revokeCertificate,
  getCertificateQr,
  downloadCertificatePdf,
} from '../controllers/certificateController.ts';
import { authenticate, requireRole } from '../middleware/auth.ts';
import { pdfUpload } from '../middleware/upload.ts';

const router = Router();

router.post('/issue', authenticate, requireRole('institution'), pdfUpload.single('file'), issueCertificate);
router.get('/', authenticate, listCertificates);
router.post('/verify', pdfUpload.single('file'), verifyUploadedPdf);
router.get('/:id', authenticate, getCertificateById);
router.get('/:id/qr', getCertificateQr);
router.get('/:id/download', authenticate, downloadCertificatePdf);
router.post('/:id/revoke', authenticate, requireRole('admin', 'institution'), revokeCertificate);

export default router;
