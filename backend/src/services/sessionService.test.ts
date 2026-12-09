import { beforeEach, describe, expect, it } from 'vitest';
import type { AuditLogInput, AuditLogRepository } from '../repositories/auditLogRepository.js';
import type { SessionRepository, StaleSessionRecord } from '../repositories/sessionRepository.js';
import type { EmailAlertPayload, EmailSender } from './emailService.js';
import { SessionService } from './sessionService.js';

describe('SessionService', () => {
  let heartbeats: Array<{ userId: string; deviceId: string; status: string }>;
  let staleList: StaleSessionRecord[];
  let markedOfflineIds: string[];
  let loggedOutUsers: string[];
  let allowEmployeeLogout: boolean;
  let auditLogs: AuditLogInput[];
  let sentEmails: EmailAlertPayload[];
  let service: SessionService;

  beforeEach(() => {
    heartbeats = [];
    staleList = [];
    markedOfflineIds = [];
    loggedOutUsers = [];
    allowEmployeeLogout = false;
    auditLogs = [];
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
        return { allowEmployeeLogout };
      },
      async updateAppSettings(next) {
        allowEmployeeLogout = next;
        return { allowEmployeeLogout };
      },
      async listAdminEmails() {
        return ['admin@company.com'];
      },
    };

    const auditRepo: AuditLogRepository = {
      async record(input) {
        auditLogs.push(input);
      },
    };

    const mailer: EmailSender = {
      async sendAdminAlert(payload) {
        sentEmails.push(payload);
      },
    };

    service = new SessionService(sessionRepo, auditRepo, mailer);
  });

  it('sends admin email and logs audit event when an employee logs out', async () => {
    await service.recordLogout('emp-1', 'devops@company.com', 'EMPLOYEE', 'dev-1');

    expect(loggedOutUsers).toContain('emp-1');
    expect(auditLogs.some((l) => l.action === 'AUTH_LOGOUT')).toBe(true);
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0]?.subject).toContain('devops@company.com');
  });

  it('toggles allowEmployeeLogout setting and logs audit event', async () => {
    const updated = await service.updateSettings('admin-1', true);
    expect(updated.allowEmployeeLogout).toBe(true);
    expect(auditLogs.some((l) => l.action === 'APP_SETTINGS_UPDATED')).toBe(true);
  });
});
