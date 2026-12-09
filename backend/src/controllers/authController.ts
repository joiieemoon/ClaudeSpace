import type { NextFunction, Request, Response } from 'express';
import type {
  LoginRequest,
  RefreshTokenRequest,
  RegisterUserRequest,
} from '@claude-workspace/shared';
import { UnauthorizedError } from '../lib/errors.js';
import { authService } from '../services/authService.js';

export async function loginController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await authService.login(req.body as LoginRequest);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function refreshController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { refreshToken } = req.body as RefreshTokenRequest;
    const result = await authService.refresh(refreshToken);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function registerUserController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) {
      throw new UnauthorizedError();
    }
    const created = await authService.registerUser(
      req.user.id,
      req.body as RegisterUserRequest,
    );
    res.status(201).json({ user: created });
  } catch (err) {
    next(err);
  }
}

export async function meController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) {
      throw new UnauthorizedError();
    }
    const user = await authService.getCurrentUser(req.user.id);
    res.json({ user });
  } catch (err) {
    next(err);
  }
}
