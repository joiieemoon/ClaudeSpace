import type { AppSettings, Role, UserSessionSummary } from '@claude-workspace/shared';
import {
  prismaAuditLogRepository,
  type AuditLogRepository,
} from '../repositories/auditLogRepository.js';
import {
  prismaSessionRepository,
  type SessionRepository,
  type UpdateAppSettingsInput,
} from '../repositories/sessionRepository.js';
import {
  nodemailerEmailSender,
  resolveAlertRecipients,
  type EmailSender,
} from './emailService.js';

/** What the auth flow needs from the session service. */
export interface AuthEventNotifier {
  recordLogin(userId: string, userEmail: string, role: Role): Promise<void>;
}

const ROLE_LABEL: Record<Role, string> = {
  ADMIN: 'Admin',
  EMPLOYEE: 'Employee',
};

export class SessionService implements AuthEventNotifier {
  constructor(
    private readonly sessions: SessionRepository = prismaSessionRepository,
    private readonly auditLogs: AuditLogRepository = prismaAuditLogRepository,
    private readonly mailer: EmailSender = nodemailerEmailSender,
  ) {}

  /**
   * The admin-controlled switch. Failures here must never break sign-in, so a
   * read error simply suppresses the alert instead of propagating.
   */
  private async areAlertsEnabled(): Promise<boolean> {
    try {
      const settings = await this.sessions.getAppSettings();
      return settings.authEmailAlertsEnabled;
    } catch (err) {
      console.error('[AlertSettingsError]', err);
      return false;
    }
  }

  /**
   * Emails are awaited: Vercel freezes the function as soon as the response is
   * sent, so a fire-and-forget send is frequently killed mid-handshake.
   */
  private async notifyAdmins(subject: string, text: string): Promise<void> {
    if (!(await this.areAlertsEnabled())) return;

    try {
      const recipients = resolveAlertRecipients(
        await this.sessions.listAdminEmails(),
      );
      if (recipients.length === 0) return;
      await this.mailer.sendAdminAlert({ to: recipients, subject, text });
    } catch (err) {
      console.error('[EmailAlertError]', err);
    }
  }

  async recordLogin(
    userId: string,
    userEmail: string,
    role: Role,
  ): Promise<void> {
    await this.notifyAdmins(
      `[Claude Workspace] ${ROLE_LABEL[role]} logged in: ${userEmail}`,
      `${
        ROLE_LABEL[role]
      } ${userEmail} signed in to Claude Workspace Manager at ${new Date().toISOString()}.\n\nUser ID: ${userId}`,
    );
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

    await this.notifyAdmins(
      `[Claude Workspace] ${ROLE_LABEL[role]} logged out: ${userEmail}`,
      `${
        ROLE_LABEL[role]
      } ${userEmail} logged out of Claude Workspace Manager at ${new Date().toISOString()}.\n\nUser ID: ${userId}${
        deviceId ? `\nDevice ID: ${deviceId}` : ''
      }`,
    );
  }

  async recordUninstall(userId: string): Promise<void> {
    await this.sessions.markLoggedOut(userId);
    await this.auditLogs.record({
      actorId: userId,
      action: 'EXTENSION_UNINSTALLED',
      targetType: 'User',
      targetId: userId,
    });

    await this.notifyAdmins(
      `[Claude Workspace] Extension uninstalled by user ${userId}`,
      `User ID ${userId} uninstalled Claude Workspace Manager at ${new Date().toISOString()}.`,
    );
  }

  async listSessions(): Promise<UserSessionSummary[]> {
    return this.sessions.listAllSessions();
  }

  async getSettings(): Promise<AppSettings> {
    return this.sessions.getAppSettings();
  }

  async updateSettings(
    actorId: string,
    input: UpdateAppSettingsInput,
  ): Promise<AppSettings> {
    const updated = await this.sessions.updateAppSettings(input);
    await this.auditLogs.record({
      actorId,
      action: 'APP_SETTINGS_UPDATED',
      targetType: 'AppSettings',
      targetId: 'default',
      metadata: { ...input },
    });
    return updated;
  }
}

export const sessionService = new SessionService();
