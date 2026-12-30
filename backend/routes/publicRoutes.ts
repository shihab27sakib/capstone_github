import { Router } from 'express';
import {
  publicVerifyById,
  downloadSamplePublicCertificate,
} from '../controllers/certificateController.ts';
import {
  getPublicOverview,
  getPublicTransactions,
} from '../controllers/adminController.ts';

const router = Router();

router.get('/verify/:certificateId', publicVerifyById);
router.get('/sample-pdf/:certificateId', downloadSamplePublicCertificate);
router.get('/overview', getPublicOverview);
router.get('/transactions', getPublicTransactions);

export default router;
