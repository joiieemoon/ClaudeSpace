import { Router } from 'express';
import {
  LoginRequestSchema,
  RefreshTokenRequestSchema,
  RegisterUserRequestSchema,
} from '@claude-workspace/shared';
import {
  loginController,
  meController,
  refreshController,
  registerUserController,
} from '../controllers/authController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

export const authRouter = Router();

authRouter.post('/login', validateBody(LoginRequestSchema), loginController);
authRouter.post('/refresh', validateBody(RefreshTokenRequestSchema), refreshController);
authRouter.get('/me', requireAuth, meController);
authRouter.post(
  '/users',
  requireAuth,
  requireRole('ADMIN'),
  validateBody(RegisterUserRequestSchema),
  registerUserController,
);
