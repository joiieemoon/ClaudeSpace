import { Router } from 'express';
import {
  AssignProjectRequestSchema,
  CreateProjectRequestSchema,
  CreateWorkspaceRequestSchema,
  RegisterUserRequestSchema,
  UpdateUserRequestSchema,
} from '@claude-workspace/shared';
import { registerUserController } from '../controllers/authController.js';
import {
  assignProjectController,
  createProjectController,
  createWorkspaceController,
  deleteProjectController,
  deleteWorkspaceController,
  listProjectAssignmentsController,
  listUsersController,
  listWorkspacesController,
  unassignProjectController,
  updateUserController,
} from '../controllers/workspaceController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

export const workspaceRouter = Router();

workspaceRouter.use(requireAuth);

workspaceRouter.get('/workspaces', listWorkspacesController);
workspaceRouter.post(
  '/workspaces',
  requireRole('ADMIN'),
  validateBody(CreateWorkspaceRequestSchema),
  createWorkspaceController,
);

workspaceRouter.post(
  '/projects',
  requireRole('ADMIN'),
  validateBody(CreateProjectRequestSchema),
  createProjectController,
);
workspaceRouter.delete(
  '/workspaces/:workspaceId',
  requireRole('ADMIN'),
  deleteWorkspaceController,
);
workspaceRouter.delete(
  '/projects/:projectId',
  requireRole('ADMIN'),
  deleteProjectController,
);

workspaceRouter.get('/users', requireRole('ADMIN'), listUsersController);
workspaceRouter.post(
  '/users',
  requireRole('ADMIN'),
  validateBody(RegisterUserRequestSchema),
  registerUserController,
);
workspaceRouter.patch(
  '/users/:userId',
  requireRole('ADMIN'),
  validateBody(UpdateUserRequestSchema),
  updateUserController,
);

workspaceRouter.get(
  '/projects/:projectId/assignments',
  requireRole('ADMIN'),
  listProjectAssignmentsController,
);
workspaceRouter.post(
  '/projects/:projectId/assignments',
  requireRole('ADMIN'),
  validateBody(AssignProjectRequestSchema),
  assignProjectController,
);
workspaceRouter.delete(
  '/projects/:projectId/assignments/:userId',
  requireRole('ADMIN'),
  unassignProjectController,
);
