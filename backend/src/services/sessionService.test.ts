import { beforeEach, describe, expect, it } from 'vitest';
import type { AppSettings } from '@claude-workspace/shared';
import type { AuditLogInput, AuditLogRepository } from '../repositories/auditLogRepository.js';
import type {
  SessionRepository,
  StaleSessionRecord,
  UpdateAppSettingsInput,
} from '../repositories/sessionRepository.js';
import type { EmailAlertPayload, EmailSender } from './emailService.js';
import { SessionService } from './sessionService.js';

describe('SessionService', () => {
  let heartbeats: Array<{ userId: string; deviceId: string; status: string }>;
  let staleList: StaleSessionRecord[];
  let markedOfflineIds: string[];
  let loggedOutUsers: string[];
  let settings: AppSettings;
  let auditLogs: AuditLogInput[];
  let authEvents: Array<{ id: string; actorId: string; action: string }>;
  let sentEmails: EmailAlertPayload[];
  let service: SessionService;

  beforeEach(() => {
    heartbeats = [];
    staleList = [];
    markedOfflineIds = [];
    loggedOutUsers = [];
    settings = { allowEmployeeLogout: false, authEmailAlertsEnabled: true };
    auditLogs = [];
    authEvents = [];
    sentEmails = [];

    const sessionRepo: SessionRepository = {
      async upsertHeartbeat(input) {
        heartbeats.push(input);
      },
      async markLoggedOut(userId) {
        loggedOutUsers.push(userId);
      },
      async listAllSessions() {
        return [];
      },
      async findStaleEmployeeSessions() {
        return staleList;
      },
      async markOfflineAndAlerted(sessionId) {
        markedOfflineIds.push(sessionId);
      },
      async getAppSettings() {
        return { ...settings };
      },
      async updateAppSettings(input: UpdateAppSettingsInput) {
        settings = { ...settings, ...input };
        return { ...settings };
      },
      async listAdminEmails() {
        return ['admin@company.com'];
      },
    };

    const auditRepo: AuditLogRepository = {
      async record(input) {
        const id = `log-${auditLogs.length + 1}`;
        auditLogs.push(input);
        authEvents.push({ id, actorId: input.actorId, action: input.action });
        return { id };
      },
      async findEarliestEventId(actorId, action) {
        const first = authEvents.find(
          (e) => e.actorId === actorId && e.action === action,
        );
        return first?.id ?? null;
      },
    };

    const mailer: EmailSender = {
      async sendAdminAlert(payload) {
        sentEmails.push(payload);
      },
    };

    service = new SessionService(sessionRepo, auditRepo, mailer);
  });

  it('emails admins and logs an audit event when a user logs in', async () => {
    await service.recordLogin('emp-1', 'devops@company.com', 'EMPLOYEE');

    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0]?.to).toContain('admin@company.com');
    expect(sentEmails[0]?.subject).toContain('logged in');
    expect(sentEmails[0]?.subject).toContain('devops@company.com');
  });

  it('sends admin email and logs audit event when a user logs out', async () => {
    await service.recordLogout('emp-1', 'devops@company.com', 'EMPLOYEE', 'dev-1');

    expect(loggedOutUsers).toContain('emp-1');
    expect(auditLogs.some((l) => l.action === 'AUTH_LOGOUT')).toBe(true);
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0]?.to).toContain('admin@company.com');
    expect(sentEmails[0]?.subject).toContain('devops@company.com');
    expect(sentEmails[0]?.text).toContain('dev-1');
  });

  it('notifies on admin sign-in and sign-out too', async () => {
    await service.recordLogin('adm-1', 'shubham@moontechnolabs.com', 'ADMIN');
    await service.recordLogout('adm-1', 'shubham@moontechnolabs.com', 'ADMIN');

    expect(sentEmails).toHaveLength(2);
    expect(sentEmails[0]?.subject).toContain('Admin logged in');
    expect(sentEmails[1]?.subject).toContain('Admin logged out');
  });

  it('sends nothing while the admin has switched the alerts off', async () => {
    settings.authEmailAlertsEnabled = false;

    await service.recordLogin('emp-1', 'devops@company.com', 'EMPLOYEE');
    await service.recordLogout('emp-1', 'devops@company.com', 'EMPLOYEE');
    await service.recordUninstall('emp-1');

    expect(sentEmails).toHaveLength(0);
    // The audit trail is independent of the email switch.
    expect(auditLogs.some((l) => l.action === 'AUTH_LOGOUT')).toBe(true);
    expect(auditLogs.some((l) => l.action === 'EXTENSION_UNINSTALLED')).toBe(true);
  });

  it('sends one alert when the same logout request arrives more than once', async () => {
    await service.recordLogout('emp-1', 'devops@company.com', 'EMPLOYEE', 'dev-1');
    await service.recordLogout('emp-1', 'devops@company.com', 'EMPLOYEE', 'dev-1');
    await service.recordLogout('emp-1', 'devops@company.com', 'EMPLOYEE', 'dev-1');

    expect(sentEmails).toHaveLength(1);
    // Every call is still audited, only the email is collapsed.
    expect(auditLogs.filter((l) => l.action === 'AUTH_LOGOUT')).toHaveLength(3);
  });

  it('sends one alert when the same sign-in request arrives more than once', async () => {
    // Two requests for one click, each with its own audit row.
    authEvents.push({ id: 'login-1', actorId: 'emp-1', action: 'AUTH_LOGIN' });
    authEvents.push({ id: 'login-2', actorId: 'emp-1', action: 'AUTH_LOGIN' });

    await service.recordLogin('emp-1', 'devops@company.com', 'EMPLOYEE', 'login-1');
    await service.recordLogin('emp-1', 'devops@company.com', 'EMPLOYEE', 'login-2');

    expect(sentEmails).toHaveLength(1);
  });

  it('never fails a login when the settings read explodes', async () => {
    const failingRepo = {
      ...({
        async getAppSettings() {
          throw new Error('db down');
        },
      } as Partial<SessionRepository>),
    } as SessionRepository;

    const isolated = new SessionService(failingRepo, {
      async record() {
        return { id: 'log-x' };
      },
      async findEarliestEventId() {
        return null;
      },
    } as AuditLogRepository, {
      async sendAdminAlert(payload) {
        sentEmails.push(payload);
      },
    });

    await expect(
      isolated.recordLogin('emp-1', 'devops@company.com', 'EMPLOYEE'),
    ).resolves.toBeUndefined();
    expect(sentEmails).toHaveLength(0);
  });

  it('updates settings partially and logs audit event', async () => {
    const updated = await service.updateSettings('admin-1', {
      allowEmployeeLogout: true,
    });
    expect(updated.allowEmployeeLogout).toBe(true);
    expect(updated.authEmailAlertsEnabled).toBe(true);
    expect(auditLogs.some((l) => l.action === 'APP_SETTINGS_UPDATED')).toBe(true);

    const toggled = await service.updateSettings('admin-1', {
      authEmailAlertsEnabled: false,
    });
    expect(toggled.authEmailAlertsEnabled).toBe(false);
    expect(toggled.allowEmployeeLogout).toBe(true);
  });
});
