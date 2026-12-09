import { z } from 'zod';
import {
  ClaudeUrlSchema,
  ProjectSchema,
  UserSummarySchema,
  WorkspaceSchema,
} from './workspace.js';

export const CreateWorkspaceRequestSchema = z.object({
  name: z.string().trim().min(2, 'Workspace name must be at least 2 characters').max(80),
  description: z.string().trim().max(240).optional(),
  icon: z.string().trim().min(1).max(16).default('folder'),
});
export type CreateWorkspaceRequest = z.infer<typeof CreateWorkspaceRequestSchema>;

export const CreateProjectRequestSchema = z.object({
  workspaceId: z.string().min(1, 'Workspace is required'),
  name: z.string().trim().min(2, 'Project name must be at least 2 characters').max(80),
  description: z.string().trim().max(240).optional(),
  color: z.string().trim().min(1).max(32).default('#D97757'),
  claudeProjectUrl: z
    .union([ClaudeUrlSchema, z.literal('')])
    .optional()
    .transform((val) => (val === '' ? undefined : val)),
});
export type CreateProjectRequest = z.infer<typeof CreateProjectRequestSchema>;

export const AssignProjectRequestSchema = z.object({
  userId: z.string().min(1, 'User ID is required'),
});
export type AssignProjectRequest = z.infer<typeof AssignProjectRequestSchema>;

export const WorkspaceWithProjectsSchema = WorkspaceSchema.extend({
  projects: z.array(ProjectSchema),
});
export type WorkspaceWithProjects = z.infer<typeof WorkspaceWithProjectsSchema>;

export const WorkspacesResponseSchema = z.object({
  workspaces: z.array(WorkspaceWithProjectsSchema),
  allowEmployeeLogout: z.boolean().default(false),
});
export type WorkspacesResponse = z.infer<typeof WorkspacesResponseSchema>;

export const ProjectAssignmentSummarySchema = z.object({
  id: z.string().min(1),
  projectId: z.string().min(1),
  user: UserSummarySchema,
  createdAt: z.string().datetime(),
});
export type ProjectAssignmentSummary = z.infer<typeof ProjectAssignmentSummarySchema>;
