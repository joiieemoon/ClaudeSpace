import bcrypt from 'bcryptjs';
import type {
  AdminUser,
  CreateProjectRequest,
  CreateWorkspaceRequest,
  Project,
  ProjectAssignmentSummary,
  Role,
  UpdateUserRequest,
  Workspace,
  WorkspaceWithProjects,
} from '@claude-workspace/shared';
import { ConflictError, NotFoundError } from '../lib/errors.js';
import {
  prismaAuditLogRepository,
  type AuditLogRepository,
} from '../repositories/auditLogRepository.js';
import {
  prismaUserRepository,
  type UserRepository,
} from '../repositories/userRepository.js';
import {
  prismaWorkspaceRepository,
  type WorkspaceRepository,
} from '../repositories/workspaceRepository.js';

function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${base || 'workspace'}-${suffix}`;
}

export class WorkspaceService {
  constructor(
    private readonly workspaces: WorkspaceRepository = prismaWorkspaceRepository,
    private readonly users: UserRepository = prismaUserRepository,
    private readonly auditLogs: AuditLogRepository = prismaAuditLogRepository,
  ) {}

  async listWorkspacesForUser(
    userId: string,
    role: Role,
  ): Promise<WorkspaceWithProjects[]> {
    if (role === 'ADMIN') {
      return this.workspaces.listAllWithProjects();
    }
    return this.workspaces.listAssignedWithProjects(userId);
  }

  async createWorkspace(
    actorId: string,
    input: CreateWorkspaceRequest,
  ): Promise<Workspace> {
    const created = await this.workspaces.createWorkspace({
      name: input.name,
      slug: slugify(input.name),
      ...(input.description ? { description: input.description } : {}),
      icon: input.icon,
    });

    await this.auditLogs.record({
      actorId,
      action: 'WORKSPACE_CREATED',
      targetType: 'Workspace',
      targetId: created.id,
      metadata: { name: created.name },
    });

    return created;
  }

  async createProject(
    actorId: string,
    input: CreateProjectRequest,
  ): Promise<Project> {
    const workspace = await this.workspaces.findWorkspaceById(input.workspaceId);
    if (!workspace) {
      throw new NotFoundError('Workspace not found');
    }

    const created = await this.workspaces.createProject({
      workspaceId: input.workspaceId,
      name: input.name,
      ...(input.description ? { description: input.description } : {}),
      color: input.color,
      ...(input.claudeProjectUrl
        ? { claudeProjectUrl: input.claudeProjectUrl }
        : {}),
    });

    await this.auditLogs.record({
      actorId,
      action: 'PROJECT_CREATED',
      targetType: 'Project',
      targetId: created.id,
      metadata: { workspaceId: input.workspaceId, name: created.name },
    });

    return created;
  }

  async deleteWorkspace(actorId: string, workspaceId: string): Promise<void> {
    const workspace = await this.workspaces.findWorkspaceById(workspaceId);
    if (!workspace) {
      throw new NotFoundError('Workspace not found');
    }

    const deleted = await this.workspaces.deleteWorkspace(workspaceId);
    if (!deleted) {
      throw new NotFoundError('Workspace not found');
    }

    await this.auditLogs.record({
      actorId,
      action: 'WORKSPACE_DELETED',
      targetType: 'Workspace',
      targetId: workspaceId,
      metadata: { name: workspace.name },
    });
  }

  async deleteProject(actorId: string, projectId: string): Promise<void> {
    const project = await this.workspaces.findProjectById(projectId);
    if (!project) {
      throw new NotFoundError('Project not found');
    }

    const deleted = await this.workspaces.deleteProject(projectId);
    if (!deleted) {
      throw new NotFoundError('Project not found');
    }

    await this.auditLogs.record({
      actorId,
      action: 'PROJECT_DELETED',
      targetType: 'Project',
      targetId: projectId,
      metadata: { workspaceId: project.workspaceId, name: project.name },
    });
  }

  async listUsers(): Promise<AdminUser[]> {
    return this.users.listAllUsers();
  }

  async updateUser(
    actorId: string,
    targetUserId: string,
    input: UpdateUserRequest,
  ): Promise<AdminUser> {
    const existing = await this.users.findById(targetUserId);
    if (!existing) {
      throw new NotFoundError('User not found');
    }

    if (input.email && input.email.toLowerCase() !== existing.email) {
      const conflict = await this.users.findByEmail(input.email);
      if (conflict) {
        throw new ConflictError('A user with this email already exists');
      }
    }

    const passwordHash = input.password
      ? await bcrypt.hash(input.password, 12)
      : undefined;

    const updated = await this.users.update(targetUserId, {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.email !== undefined ? { email: input.email } : {}),
      ...(passwordHash !== undefined ? { passwordHash } : {}),
      ...(input.role !== undefined ? { role: input.role } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    });

    await this.auditLogs.record({
      actorId,
      action: 'USER_UPDATED',
      targetType: 'User',
      targetId: targetUserId,
      metadata: {
        role: updated.role,
        isActive: updated.isActive,
        passwordChanged: Boolean(passwordHash),
      },
    });

    return updated;
  }

  async listProjectAssignments(
    projectId: string,
  ): Promise<ProjectAssignmentSummary[]> {
    const project = await this.workspaces.findProjectById(projectId);
    if (!project) {
      throw new NotFoundError('Project not found');
    }
    return this.workspaces.listProjectAssignments(projectId);
  }

  async assignUserToProject(
    actorId: string,
    projectId: string,
    userId: string,
  ): Promise<ProjectAssignmentSummary> {
    const [project, targetUser] = await Promise.all([
      this.workspaces.findProjectById(projectId),
      this.users.findById(userId),
    ]);

    if (!project) {
      throw new NotFoundError('Project not found');
    }
    if (!targetUser || !targetUser.isActive) {
      throw new NotFoundError('Target user not found');
    }

    const assignment = await this.workspaces.assignUserToProject(
      projectId,
      userId,
      actorId,
    );

    await this.auditLogs.record({
      actorId,
      action: 'PROJECT_USER_ASSIGNED',
      targetType: 'Project',
      targetId: projectId,
      metadata: { assignedUserId: userId },
    });

    return assignment;
  }

  async unassignUserFromProject(
    actorId: string,
    projectId: string,
    userId: string,
  ): Promise<void> {
    const removed = await this.workspaces.unassignUserFromProject(
      projectId,
      userId,
    );
    if (!removed) {
      throw new NotFoundError('Assignment not found');
    }

    await this.auditLogs.record({
      actorId,
      action: 'PROJECT_USER_UNASSIGNED',
      targetType: 'Project',
      targetId: projectId,
      metadata: { unassignedUserId: userId },
    });
  }
}

export const workspaceService = new WorkspaceService();
