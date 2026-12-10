import type {
  AppSettings,
  SessionStatus,
  UserSessionSummary,
} from '@claude-workspace/shared';
import { prisma } from '../lib/prisma.js';

export interface StaleSessionRecord {
  id: string;
  userId: string;
  deviceId: string;
  userEmail: string;
  userName: string;
}

export interface SessionRepository {
  upsertHeartbeat(input: {
    userId: string;
    deviceId: string;
    status: 'ACTIVE_ON_CLAUDE' | 'IDLE' | 'CLAUDE_CLOSED';
    activeUrl?: string;
  }): Promise<void>;
  markLoggedOut(userId: string, deviceId?: string): Promise<void>;
  listAllSessions(): Promise<UserSessionSummary[]>;
  findStaleEmployeeSessions(cutoff: Date): Promise<StaleSessionRecord[]>;
  markOfflineAndAlerted(sessionId: string): Promise<void>;
  getAppSettings(): Promise<AppSettings>;
  updateAppSettings(input: UpdateAppSettingsInput): Promise<AppSettings>;
  listAdminEmails(): Promise<string[]>;
}

export interface UpdateAppSettingsInput {
  allowEmployeeLogout?: boolean;
  authEmailAlertsEnabled?: boolean;
}

export const prismaSessionRepository: SessionRepository = {
  async upsertHeartbeat(input) {
    await prisma.userSession.upsert({
      where: {
        userId_deviceId: {
          userId: input.userId,
          deviceId: input.deviceId,
        },
      },
      update: {
        status: input.status,
        activeUrl: input.activeUrl ?? null,
        lastHeartbeatAt: new Date(),
        ...(input.status === 'ACTIVE_ON_CLAUDE' ? { alertSentAt: null } : {}),
      },
      create: {
        userId: input.userId,
        deviceId: input.deviceId,
        status: input.status,
        activeUrl: input.activeUrl ?? null,
        lastHeartbeatAt: new Date(),
      },
    });
  },

  async markLoggedOut(userId, deviceId) {
    if (deviceId) {
      await prisma.userSession.upsert({
        where: { userId_deviceId: { userId, deviceId } },
        update: {
          status: 'LOGGED_OUT',
          alertSentAt: new Date(),
          lastHeartbeatAt: new Date(),
        },
        create: {
          userId,
          deviceId,
          status: 'LOGGED_OUT',
          alertSentAt: new Date(),
        },
      });
      return;
    }

    await prisma.userSession.updateMany({
      where: { userId },
      data: {
        status: 'LOGGED_OUT',
        alertSentAt: new Date(),
      },
    });
  },

  async listAllSessions() {
    const rows = await prisma.userSession.findMany({
      orderBy: { lastHeartbeatAt: 'desc' },
      include: {
        user: {
          select: { id: true, name: true, email: true, role: true },
        },
      },
    });

    return rows.map((r) => ({
      id: r.id,
      userId: r.userId,
      deviceId: r.deviceId,
      status: r.status as SessionStatus,
      lastHeartbeatAt: r.lastHeartbeatAt.toISOString(),
      user: r.user,
    }));
  },

  async findStaleEmployeeSessions(cutoff) {
    const rows = await prisma.userSession.findMany({
      where: {
        status: { in: ['ACTIVE_ON_CLAUDE', 'IDLE', 'CLAUDE_CLOSED'] },
        alertSentAt: null,
        lastHeartbeatAt: { lt: cutoff },
        user: { role: 'EMPLOYEE', isActive: true },
      },
      include: {
        user: {
          select: { email: true, name: true },
        },
      },
    });

    return rows.map((r) => ({
      id: r.id,
      userId: r.userId,
      deviceId: r.deviceId,
      userEmail: r.user.email,
      userName: r.user.name,
    }));
  },

  async markOfflineAndAlerted(sessionId) {
    await prisma.userSession.update({
      where: { id: sessionId },
      data: {
        status: 'OFFLINE',
        alertSentAt: new Date(),
      },
    });
  },

  async getAppSettings() {
    const row = await prisma.appSettings.upsert({
      where: { id: 'default' },
      update: {},
      create: {
        id: 'default',
        allowEmployeeLogout: false,
        authEmailAlertsEnabled: true,
      },
    });
    return {
      allowEmployeeLogout: row.allowEmployeeLogout,
      authEmailAlertsEnabled: row.authEmailAlertsEnabled,
    };
  },

  async updateAppSettings(input) {
    const row = await prisma.appSettings.upsert({
      where: { id: 'default' },
      update: input,
      create: {
        id: 'default',
        allowEmployeeLogout: false,
        authEmailAlertsEnabled: true,
        ...input,
      },
    });
    return {
      allowEmployeeLogout: row.allowEmployeeLogout,
      authEmailAlertsEnabled: row.authEmailAlertsEnabled,
    };
  },

  async listAdminEmails() {
    const admins = await prisma.user.findMany({
      where: { role: 'ADMIN', isActive: true },
      select: { email: true },
    });
    return admins.map((a) => a.email);
  },
};
