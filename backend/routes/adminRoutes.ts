import { Router } from 'express';
import {
  getAdminDashboard,
  listUsersAdmin,
  updateUserStatusAdmin,
  getActivityLogsAdmin,
} from '../controllers/adminController.ts';
import { authenticate, requireRole } from '../middleware/auth.ts';

const router = Router();

router.use(authenticate, requireRole('admin'));

router.get('/dashboard', getAdminDashboard);
router.get('/users', listUsersAdmin);
router.patch('/users/:id/status', updateUserStatusAdmin);
router.get('/logs', getActivityLogsAdmin);

export default router;
