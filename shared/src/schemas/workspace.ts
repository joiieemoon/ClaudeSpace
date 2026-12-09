import { z } from 'zod';

export const RoleSchema = z.enum(['ADMIN', 'EMPLOYEE']);
export type Role = z.infer<typeof RoleSchema>;

export const ThemeModeSchema = z.enum(['light', 'dark']);
export type ThemeMode = z.infer<typeof ThemeModeSchema>;

export const ClaudeUrlSchema = z
  .string()
  .url()
  .refine(
    (value) => {
      try {
        const parsed = new URL(value);
        return (
          parsed.protocol === 'https:' &&
          parsed.hostname === 'claude.ai' &&
          (parsed.pathname.startsWith('/chat/') ||
            parsed.pathname.startsWith('/project/') ||
            parsed.pathname.startsWith('/code/project/'))
        );
      } catch {
        return false;
      }
    },
    {
      message:
        'URL must be a valid https://claude.ai/chat/... or https://claude.ai/project/... link',
    },
  );

export const ClaudeChatUrlSchema = ClaudeUrlSchema;

export const WorkspaceSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(80),
  slug: z.string().min(1).max(80),
  description: z.string().max(240).optional(),
  icon: z.string().min(1).max(16).default('folder'),
});
export type Workspace = z.infer<typeof WorkspaceSchema>;

export const ProjectSchema = z.object({
  id: z.string().min(1),
  workspaceId: z.string().min(1),
  name: z.string().min(1).max(80),
  description: z.string().max(240).optional(),
  color: z.string().min(1).max(32).default('#D97757'),
  claudeProjectUrl: ClaudeUrlSchema.optional().nullable(),
});
export type Project = z.infer<typeof ProjectSchema>;

export const SavedChatRefSchema = z.object({
  id: z.string().min(1),
  projectId: z.string().min(1),
  title: z.string().min(1).max(160),
  url: ClaudeChatUrlSchema,
  isPinned: z.boolean().default(false),
  updatedAt: z.string().datetime(),
});
export type SavedChatRef = z.infer<typeof SavedChatRefSchema>;

export const UserSummarySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(80),
  email: z.string().email(),
  role: RoleSchema,
});
export type UserSummary = z.infer<typeof UserSummarySchema>;

export function extractClaudeChatId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' || parsed.hostname !== 'claude.ai') {
      return null;
    }
    const match = /^\/chat\/([a-zA-Z0-9_-]+)/.exec(parsed.pathname);
    return match?.[1] ?? null;
  } catch {
    return null;
  }
}
