import { z } from 'zod';
import { UserSummarySchema } from './workspace.js';

export const SessionStatusSchema = z.enum([
  'ACTIVE_ON_CLAUDE',
  'IDLE',
  'CLAUDE_CLOSED',
  'OFFLINE',
  'LOGGED_OUT',
]);
export type SessionStatus = z.infer<typeof SessionStatusSchema>;

export const HeartbeatRequestSchema = z.object({
  deviceId: z.string().min(1).max(128),
  status: z.enum(['ACTIVE_ON_CLAUDE', 'IDLE', 'CLAUDE_CLOSED']),
  activeUrl: z.string().max(500).optional(),
});
export type HeartbeatRequest = z.infer<typeof HeartbeatRequestSchema>;

export const UserSessionSummarySchema = z.object({
  id: z.string().min(1),
  userId: z.string().min(1),
  deviceId: z.string().min(1),
  status: SessionStatusSchema,
  lastHeartbeatAt: z.string().datetime(),
  user: UserSummarySchema,
});
export type UserSessionSummary = z.infer<typeof UserSessionSummarySchema>;

export const AppSettingsSchema = z.object({
  allowEmployeeLogout: z.boolean(),
});
export type AppSettings = z.infer<typeof AppSettingsSchema>;

export const UpdateAppSettingsRequestSchema = z.object({
  allowEmployeeLogout: z.boolean(),
});
export type UpdateAppSettingsRequest = z.infer<typeof UpdateAppSettingsRequestSchema>;
