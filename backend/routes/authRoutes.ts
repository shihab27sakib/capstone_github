import { Router } from 'express';
import {
  registerUser,
  loginUser,
  getProfile,
  updateProfile,
  getAdminStatus,
  claimFirstAdmin,
  adminLogin,
} from '../controllers/authController.ts';
import { authenticate } from '../middleware/auth.ts';

const router = Router();

router.post('/register', registerUser);
router.post('/login', loginUser);
router.get('/profile', authenticate, getProfile);
router.patch('/profile', authenticate, updateProfile);

router.get('/admin-status', getAdminStatus);
router.post('/admin-claim', claimFirstAdmin);
router.post('/admin-login', adminLogin);

export default router;
