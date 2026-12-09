import type { NextFunction, Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { ForbiddenError, UnauthorizedError } from '../lib/errors.js';
import { signAccessToken } from '../lib/jwt.js';
import { requireAuth, requireRole } from './auth.js';

describe('auth middleware', () => {
  it('attaches req.user when Bearer token is valid', () => {
    const token = signAccessToken({
      sub: 'usr-1',
      email: 'admin@company.com',
      role: 'ADMIN',
    });
    const req = { headers: { authorization: `Bearer ${token}` } } as Request;
    const res = {} as Response;
    const next = vi.fn() as unknown as NextFunction;

    requireAuth(req, res, next);

    expect(req.user).toEqual({
      id: 'usr-1',
      email: 'admin@company.com',
      role: 'ADMIN',
    });
    expect(next).toHaveBeenCalledWith();
  });

  it('passes UnauthorizedError when Authorization header is missing', () => {
    const req = { headers: {} } as Request;
    const res = {} as Response;
    const next = vi.fn();

    requireAuth(req, res, next as unknown as NextFunction);

    expect(next.mock.calls[0]?.[0]).toBeInstanceOf(UnauthorizedError);
  });

  it('enforces role via requireRole', () => {
    const req = {
      user: { id: 'usr-2', email: 'emp@company.com', role: 'EMPLOYEE' },
    } as Request;
    const res = {} as Response;
    const next = vi.fn();

    requireRole('ADMIN')(req, res, next as unknown as NextFunction);

    expect(next.mock.calls[0]?.[0]).toBeInstanceOf(ForbiddenError);
  });
});
