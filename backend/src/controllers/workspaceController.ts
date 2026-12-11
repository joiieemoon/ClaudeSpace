import type { NextFunction, Request, Response } from 'express';
import type {
  AssignProjectRequest,
  CreateProjectRequest,
  CreateWorkspaceRequest,
  UpdateUserRequest,
} from '@claude-workspace/shared';
import { UnauthorizedError } from '../lib/errors.js';
import { sessionService } from '../services/sessionService.js';
import { workspaceService } from '../services/workspaceService.js';

export async function listWorkspacesController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) throw new UnauthorizedError();
    const [workspaces, settings] = await Promise.all([
      workspaceService.listWorkspacesForUser(req.user.id, req.user.role),
      sessionService.getSettings(),
    ]);
    res.json({
      workspaces,
      allowEmployeeLogout: settings.allowEmployeeLogout,
      authEmailAlertsEnabled: settings.authEmailAlertsEnabled,
    });
  } catch (err) {
    next(err);
  }
}

export async function createWorkspaceController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) throw new UnauthorizedError();
    const workspace = await workspaceService.createWorkspace(
      req.user.id,
      req.body as CreateWorkspaceRequest,
    );
    res.status(201).json({ workspace });
  } catch (err) {
    next(err);
  }
}

export async function createProjectController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) throw new UnauthorizedError();
    const project = await workspaceService.createProject(
      req.user.id,
      req.body as CreateProjectRequest,
    );
    res.status(201).json({ project });
  } catch (err) {
    next(err);
  }
}

export async function listUsersController(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const users = await workspaceService.listUsers();
    res.json({ users });
  } catch (err) {
    next(err);
  }
}

export async function updateUserController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) throw new UnauthorizedError();
    const userId = String(req.params.userId ?? '');
    const user = await workspaceService.updateUser(
      req.user.id,
      userId,
      req.body as UpdateUserRequest,
    );
    res.json({ user });
  } catch (err) {
    next(err);
  }
}

export async function listProjectAssignmentsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const projectId = String(req.params.projectId ?? '');
    const assignments = await workspaceService.listProjectAssignments(projectId);
    res.json({ assignments });
  } catch (err) {
    next(err);
  }
}

export async function assignProjectController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) throw new UnauthorizedError();
    const projectId = String(req.params.projectId ?? '');
    const { userId } = req.body as AssignProjectRequest;
    const assignment = await workspaceService.assignUserToProject(
      req.user.id,
      projectId,
      userId,
    );
    res.status(201).json({ assignment });
  } catch (err) {
    next(err);
  }
}

export async function unassignProjectController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) throw new UnauthorizedError();
    const projectId = String(req.params.projectId ?? '');
    const userId = String(req.params.userId ?? '');
    await workspaceService.unassignUserFromProject(req.user.id, projectId, userId);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

export async function deleteWorkspaceController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) throw new UnauthorizedError();
    const workspaceId = String(req.params.workspaceId ?? '');
    await workspaceService.deleteWorkspace(req.user.id, workspaceId);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

export async function deleteProjectController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) throw new UnauthorizedError();
    const projectId = String(req.params.projectId ?? '');
    await workspaceService.deleteProject(req.user.id, projectId);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}
