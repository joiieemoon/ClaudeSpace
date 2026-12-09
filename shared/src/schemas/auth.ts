import { z } from 'zod';
import { UserSummarySchema } from './workspace.js';

export const LoginRequestSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(5, 'Password must be at least 5 characters'),
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const RegisterUserRequestSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(5, 'Password must be at least 5 characters').max(128),
  role: z.enum(['ADMIN', 'EMPLOYEE']).default('EMPLOYEE'),
});
export type RegisterUserRequest = z.infer<typeof RegisterUserRequestSchema>;

export const UpdateUserRequestSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80).optional(),
  email: z.string().trim().email('Enter a valid email address').optional(),
  password: z
    .union([
      z.string().min(5, 'Password must be at least 5 characters').max(128),
      z.literal(''),
    ])
    .optional()
    .transform((v) => (v === '' ? undefined : v)),
  role: z.enum(['ADMIN', 'EMPLOYEE']).optional(),
  isActive: z.boolean().optional(),
});
export type UpdateUserRequest = z.infer<typeof UpdateUserRequestSchema>;

export const AdminUserSchema = UserSummarySchema.extend({
  isActive: z.boolean(),
});
export type AdminUser = z.infer<typeof AdminUserSchema>;

export const AuthTokensSchema = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
  expiresInSeconds: z.number().int().positive(),
});
export type AuthTokens = z.infer<typeof AuthTokensSchema>;

export const LoginResponseSchema = z.object({
  user: UserSummarySchema,
  tokens: AuthTokensSchema,
});
export type LoginResponse = z.infer<typeof LoginResponseSchema>;

export const RefreshTokenRequestSchema = z.object({
  refreshToken: z.string().min(1),
});
export type RefreshTokenRequest = z.infer<typeof RefreshTokenRequestSchema>;

export const ApiErrorSchema = z.object({
  error: z.string(),
  code: z.string().optional(),
  details: z.unknown().optional(),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;
