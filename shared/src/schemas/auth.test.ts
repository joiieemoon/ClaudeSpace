import { describe, expect, it } from 'vitest';
import { LoginRequestSchema, LoginResponseSchema } from './auth.js';

describe('LoginRequestSchema', () => {
  it('accepts valid email and password', () => {
    const result = LoginRequestSchema.safeParse({
      email: 'admin@company.com',
      password: 'Password123!',
    });
    expect(result.success).toBe(true);
  });

  it('rejects short passwords and invalid emails', () => {
    expect(
      LoginRequestSchema.safeParse({ email: 'bad-email', password: 'Password123!' }).success,
    ).toBe(false);
    expect(
      LoginRequestSchema.safeParse({ email: 'admin@company.com', password: '123' }).success,
    ).toBe(false);
  });
});

describe('LoginResponseSchema', () => {
  it('validates login response payload', () => {
    const result = LoginResponseSchema.safeParse({
      user: {
        id: 'usr-1',
        name: 'Admin User',
        email: 'admin@company.com',
        role: 'ADMIN',
      },
      tokens: {
        accessToken: 'jwt-access',
        refreshToken: 'jwt-refresh',
        expiresInSeconds: 900,
      },
    });
    expect(result.success).toBe(true);
  });
});
