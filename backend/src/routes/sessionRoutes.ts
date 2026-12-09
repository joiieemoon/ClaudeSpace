import { Router } from 'express';
import {
  HeartbeatRequestSchema,
  UpdateAppSettingsRequestSchema,
} from '@claude-workspace/shared';
import {
  getSettingsController,
  heartbeatController,
  listSessionsController,
  logoutController,
  uninstallAlertController,
  updateSettingsController,
} from '../controllers/sessionController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

export const sessionRouter = Router();

sessionRouter.get('/alerts/uninstall', uninstallAlertController);

sessionRouter.post('/auth/logout', requireAuth, logoutController);
sessionRouter.post(
  '/sessions/heartbeat',
  requireAuth,
  validateBody(HeartbeatRequestSchema),
  heartbeatController,
);
sessionRouter.get(
  '/sessions',
  requireAuth,
  requireRole('ADMIN'),
  listSessionsController,
);

sessionRouter.get('/settings', requireAuth, getSettingsController);
sessionRouter.patch(
  '/settings',
  requireAuth,
  requireRole('ADMIN'),
  validateBody(UpdateAppSettingsRequestSchema),
  updateSettingsController,
);
