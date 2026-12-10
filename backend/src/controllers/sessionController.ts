import type { NextFunction, Request, Response } from 'express';
import type { UpdateAppSettingsRequest } from '@claude-workspace/shared';
import { UnauthorizedError } from '../lib/errors.js';
import { sessionService } from '../services/sessionService.js';

export async function logoutController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) throw new UnauthorizedError();
    const deviceId =
      typeof req.body?.deviceId === 'string' ? req.body.deviceId : undefined;
    await sessionService.recordLogout(
      req.user.id,
      req.user.email,
      req.user.role,
      deviceId,
    );
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

export async function listSessionsController(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const sessions = await sessionService.listSessions();
    res.json({ sessions });
  } catch (err) {
    next(err);
  }
}

export async function getSettingsController(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const settings = await sessionService.getSettings();
    res.json(settings);
  } catch (err) {
    next(err);
  }
}

export async function updateSettingsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) throw new UnauthorizedError();
    const { allowEmployeeLogout, authEmailAlertsEnabled } =
      req.body as UpdateAppSettingsRequest;
    const settings = await sessionService.updateSettings(req.user.id, {
      allowEmployeeLogout,
      authEmailAlertsEnabled,
    });
    res.json(settings);
  } catch (err) {
    next(err);
  }
}

export async function uninstallAlertController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const uid = typeof req.query.uid === 'string' ? req.query.uid : '';
    if (uid) {
      await sessionService.recordUninstall(uid);
    }
    res.status(200).send('Session event recorded.');
  } catch (err) {
    next(err);
  }
}
