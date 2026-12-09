import type {
  AppSettings,
  HeartbeatRequest,
  Role,
  UserSessionSummary,
} from '@claude-workspace/shared';
import {
  prismaAuditLogRepository,
  type AuditLogRepository,
} from '../repositories/auditLogRepository.js';
import {
  prismaSessionRepository,
  type SessionRepository,
} from '../repositories/sessionRepository.js';
import {
  nodemailerEmailSender,
  type EmailSender,
} from './emailService.js';

export class SessionService {
  constructor(
    private readonly sessions: SessionRepository = prismaSessionRepository,
    private readonly auditLogs: AuditLogRepository = prismaAuditLogRepository,
    private readonly mailer: EmailSender = nodemailerEmailSender,
  ) {}

  async recordHeartbeat(userId: string, input: HeartbeatRequest): Promise<void> {
    await this.sessions.upsertHeartbeat({
      userId,
      deviceId: input.deviceId,
      status: input.status,
      ...(input.activeUrl ? { activeUrl: input.activeUrl } : {}),
    });
  }

  async recordLogout(
    userId: string,
    userEmail: string,
    role: Role,
    deviceId?: string,
  ): Promise<void> {
    await this.sessions.markLoggedOut(userId, deviceId);
    await this.auditLogs.record({
      actorId: userId,
      action: 'AUTH_LOGOUT',
      targetType: 'User',
      targetId: userId,
      metadata: { role, ...(deviceId ? { deviceId } : {}) },
    });

    if (role === 'EMPLOYEE') {
      const adminEmails = await this.sessions.listAdminEmails();
      void this.mailer
        .sendAdminAlert({
          to: adminEmails,
          subject: `[Claude Workspace] Employee logged out: ${userEmail}`,
          text: `Employee ${userEmail} logged out of Claude Workspace Manager at ${new Date().toISOString()}.`,
        })
        .catch((err) => console.error('[LogoutEmailError]', err));
    }
  }

  async recordUninstall(userId: string): Promise<void> {
    await this.sessions.markLoggedOut(userId);
    await this.auditLogs.record({
      actorId: userId,
      action: 'EXTENSION_UNINSTALLED',
      targetType: 'User',
      targetId: userId,
    });

    const adminEmails = await this.sessions.listAdminEmails();
    void this.mailer
      .sendAdminAlert({
        to: adminEmails,
        subject: `[Claude Workspace] Extension uninstalled by user ${userId}`,
        text: `User ID ${userId} uninstalled Claude Workspace Manager at ${new Date().toISOString()}.`,
      })
      .catch((err) => console.error('[UninstallEmailError]', err));
  }

  async listSessions(): Promise<UserSessionSummary[]> {
    return this.sessions.listAllSessions();
  }

  async getSettings(): Promise<AppSettings> {
    return this.sessions.getAppSettings();
  }

  async updateSettings(
    actorId: string,
    allowEmployeeLogout: boolean,
  ): Promise<AppSettings> {
    const updated = await this.sessions.updateAppSettings(allowEmployeeLogout);
    await this.auditLogs.record({
      actorId,
      action: 'APP_SETTINGS_UPDATED',
      targetType: 'AppSettings',
      targetId: 'default',
      metadata: { allowEmployeeLogout },
    });
    return updated;
  }

  async checkStaleSessions(staleAfterMs = 3 * 60 * 1000): Promise<number> {
    const cutoff = new Date(Date.now() - staleAfterMs);
    const stale = await this.sessions.findStaleEmployeeSessions(cutoff);
    if (stale.length === 0) {
      return 0;
    }

    for (const s of stale) {
      await this.sessions.markOfflineAndAlerted(s.id);
      await this.auditLogs.record({
        actorId: s.userId,
        action: 'SESSION_OFFLINE_ALERT',
        targetType: 'UserSession',
        targetId: s.id,
        metadata: { deviceId: s.deviceId, userEmail: s.userEmail },
      });
    }

    return stale.length;
  }
}

export const sessionService = new SessionService();
