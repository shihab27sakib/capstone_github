import { Router } from 'express';
import {
  registerInstitution,
  listInstitutions,
  approveOrRejectInstitution,
  updateInstitutionWallet,
} from '../controllers/institutionController.ts';
import { authenticate, requireRole } from '../middleware/auth.ts';

const router = Router();

router.post('/register', registerInstitution);
router.get('/', authenticate, requireRole('admin'), listInstitutions);
router.patch('/:id/approve', authenticate, requireRole('admin'), approveOrRejectInstitution);
router.patch('/me/wallet', authenticate, requireRole('institution'), updateInstitutionWallet);

export default router;
