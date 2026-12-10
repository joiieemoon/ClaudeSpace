import bcrypt from 'bcryptjs';
import type {
  AuthTokens,
  LoginRequest,
  LoginResponse,
  RegisterUserRequest,
  UserSummary,
} from '@claude-workspace/shared';
import { env } from '../config/env.js';
import {
  ConflictError,
  NotFoundError,
  UnauthorizedError,
} from '../lib/errors.js';
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../lib/jwt.js';
import {
  prismaAuditLogRepository,
  type AuditLogRepository,
} from '../repositories/auditLogRepository.js';
import {
  prismaUserRepository,
  type UserRecord,
  type UserRepository,
} from '../repositories/userRepository.js';
import { sessionService, type AuthEventNotifier } from './sessionService.js';

function toUserSummary(user: UserRecord): UserSummary {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
}

function issueTokens(user: UserRecord): AuthTokens {
  return {
    accessToken: signAccessToken({
      sub: user.id,
      email: user.email,
      role: user.role,
    }),
    refreshToken: signRefreshToken(user.id),
    expiresInSeconds: env.JWT_ACCESS_TTL_SECONDS,
  };
}

export class AuthService {
  constructor(
    private readonly users: UserRepository = prismaUserRepository,
    private readonly auditLogs: AuditLogRepository = prismaAuditLogRepository,
    private readonly notifier: AuthEventNotifier = sessionService,
  ) {}

  async login(input: LoginRequest): Promise<LoginResponse> {
    const user = await this.users.findByEmail(input.email);
    if (!user || !user.isActive) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const passwordMatches = await bcrypt.compare(input.password, user.passwordHash);
    if (!passwordMatches) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const loginEvent = await this.auditLogs.record({
      actorId: user.id,
      action: 'AUTH_LOGIN',
      targetType: 'User',
      targetId: user.id,
    });

    // A failed notification must never block a valid sign-in.
    try {
      await this.notifier.recordLogin(
        user.id,
        user.email,
        user.role,
        loginEvent.id,
      );
    } catch (err) {
      console.error('[LoginNotificationError]', err);
    }

    return {
      user: toUserSummary(user),
      tokens: issueTokens(user),
    };
  }

  async refresh(refreshToken: string): Promise<LoginResponse> {
    const payload = verifyRefreshToken(refreshToken);
    const user = await this.users.findById(payload.sub);
    if (!user || !user.isActive) {
      throw new UnauthorizedError('Account not found or disabled');
    }

    return {
      user: toUserSummary(user),
      tokens: issueTokens(user),
    };
  }

  async registerUser(
    actorId: string,
    input: RegisterUserRequest,
  ): Promise<UserSummary> {
    const existing = await this.users.findByEmail(input.email);
    if (existing) {
      throw new ConflictError('A user with this email already exists');
    }

    const passwordHash = await bcrypt.hash(input.password, 12);
    const created = await this.users.create({
      name: input.name,
      email: input.email,
      passwordHash,
      role: input.role,
    });

    await this.auditLogs.record({
      actorId,
      action: 'USER_CREATED',
      targetType: 'User',
      targetId: created.id,
      metadata: { role: created.role },
    });

    return toUserSummary(created);
  }

  async getCurrentUser(userId: string): Promise<UserSummary> {
    const user = await this.users.findById(userId);
    if (!user || !user.isActive) {
      throw new NotFoundError('User not found');
    }
    return toUserSummary(user);
  }
}

export const authService = new AuthService();
