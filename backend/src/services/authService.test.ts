import bcrypt from 'bcryptjs';
import { beforeEach, describe, expect, it } from 'vitest';
import { ConflictError, UnauthorizedError } from '../lib/errors.js';
import type { AuditLogInput, AuditLogRepository } from '../repositories/auditLogRepository.js';
import type { CreateUserInput, UserRecord, UserRepository } from '../repositories/userRepository.js';
import { AuthService } from './authService.js';

describe('AuthService', () => {
  let users: UserRecord[];
  let recordedLogs: AuditLogInput[];
  let notifiedLogins: Array<{ id: string; email: string; role: UserRecord['role'] }>;
  let service: AuthService;

  beforeEach(async () => {
    const passwordHash = await bcrypt.hash('Password123!', 4);
    users = [
      {
        id: 'usr-1',
        name: 'Admin User',
        email: 'admin@company.com',
        passwordHash,
        role: 'ADMIN',
        isActive: true,
      },
      {
        id: 'usr-2',
        name: 'Disabled User',
        email: 'disabled@company.com',
        passwordHash,
        role: 'EMPLOYEE',
        isActive: false,
      },
    ];
    recordedLogs = [];
    notifiedLogins = [];

    const userRepo: UserRepository = {
      async findByEmail(email) {
        return users.find((u) => u.email === email.toLowerCase()) ?? null;
      },
      async findById(id) {
        return users.find((u) => u.id === id) ?? null;
      },
      async listAllActive() {
        return [];
      },
      async listAllUsers() {
        return [];
      },
      async create(input: CreateUserInput) {
        const created: UserRecord = {
          id: `usr-${users.length + 1}`,
          ...input,
          email: input.email.toLowerCase(),
          isActive: true,
        };
        users.push(created);
        return created;
      },
      async update(id, input) {
        const target = users.find((u) => u.id === id);
        if (!target) throw new Error('Not found');
        Object.assign(target, input);
        return {
          id: target.id,
          name: target.name,
          email: target.email,
          role: target.role,
          isActive: target.isActive,
        };
      },
    };

    const auditRepo: AuditLogRepository = {
      async record(input) {
        recordedLogs.push(input);
        return { id: `log-${recordedLogs.length}` };
      },
      async findEarliestEventId() {
        return null;
      },
    };

    service = new AuthService(userRepo, auditRepo, {
      async recordLogin(id, email, role) {
        notifiedLogins.push({ id, email, role });
      },
    });
  });

  it('logs in valid user, returns tokens, and records audit log', async () => {
    const res = await service.login({
      email: 'admin@company.com',
      password: 'Password123!',
    });

    expect(res.user.email).toBe('admin@company.com');
    expect(res.tokens.accessToken).toBeTruthy();
    expect(res.tokens.refreshToken).toBeTruthy();
    expect(recordedLogs).toHaveLength(1);
    expect(recordedLogs[0]?.action).toBe('AUTH_LOGIN');
    expect(notifiedLogins).toEqual([
      { id: 'usr-1', email: 'admin@company.com', role: 'ADMIN' },
    ]);
  });

  it('still signs the user in when the login notification fails', async () => {
    const userRepo: UserRepository = {
      async findByEmail() {
        return users[0] ?? null;
      },
      async findById() {
        return users[0] ?? null;
      },
      async listAllActive() {
        return [];
      },
      async listAllUsers() {
        return [];
      },
      async create(input: CreateUserInput) {
        throw new Error('not used');
      },
      async update() {
        throw new Error('not used');
      },
    };

    const resilient = new AuthService(userRepo, {
      async record(input) {
        recordedLogs.push(input);
        return { id: `log-${recordedLogs.length}` };
      },
      async findEarliestEventId() {
        return null;
      },
    }, {
      async recordLogin() {
        throw new Error('smtp down');
      },
    });

    const res = await resilient.login({
      email: 'admin@company.com',
      password: 'Password123!',
    });

    expect(res.user.id).toBe('usr-1');
    expect(res.tokens.accessToken).toBeTruthy();
  });

  it('does not notify when the credentials are wrong', async () => {
    await expect(
      service.login({ email: 'admin@company.com', password: 'WrongPassword!' }),
    ).rejects.toThrow(UnauthorizedError);

    expect(notifiedLogins).toHaveLength(0);
    expect(recordedLogs).toHaveLength(0);
  });

  it('rejects wrong password or disabled account', async () => {
    await expect(
      service.login({ email: 'admin@company.com', password: 'WrongPassword!' }),
    ).rejects.toThrow(UnauthorizedError);

    await expect(
      service.login({ email: 'disabled@company.com', password: 'Password123!' }),
    ).rejects.toThrow(UnauthorizedError);
  });

  it('refreshes tokens for active user', async () => {
    const loginRes = await service.login({
      email: 'admin@company.com',
      password: 'Password123!',
    });

    const refreshed = await service.refresh(loginRes.tokens.refreshToken);
    expect(refreshed.user.id).toBe('usr-1');
    expect(refreshed.tokens.accessToken).toBeTruthy();
  });

  it('registers a new employee and rejects duplicate emails', async () => {
    const created = await service.registerUser('usr-1', {
      name: 'New Employee',
      email: 'new@company.com',
      password: 'Password123!',
      role: 'EMPLOYEE',
    });

    expect(created.role).toBe('EMPLOYEE');
    expect(recordedLogs.some((l) => l.action === 'USER_CREATED')).toBe(true);

    await expect(
      service.registerUser('usr-1', {
        name: 'Dup',
        email: 'new@company.com',
        password: 'Password123!',
        role: 'EMPLOYEE',
      }),
    ).rejects.toThrow(ConflictError);
  });
});
