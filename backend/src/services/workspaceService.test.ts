import { beforeEach, describe, expect, it } from 'vitest';
import type {
  Project,
  ProjectAssignmentSummary,
  Workspace,
  WorkspaceWithProjects,
} from '@claude-workspace/shared';
import { ConflictError, NotFoundError } from '../lib/errors.js';
import type { AuditLogInput, AuditLogRepository } from '../repositories/auditLogRepository.js';
import type { UserRecord, UserRepository } from '../repositories/userRepository.js';
import type { WorkspaceRepository } from '../repositories/workspaceRepository.js';
import { WorkspaceService } from './workspaceService.js';

describe('WorkspaceService', () => {
  let workspaces: Workspace[];
  let projects: Project[];
  let assignments: Array<{ projectId: string; userId: string }>;
  let auditLogs: AuditLogInput[];
  let service: WorkspaceService;

  beforeEach(() => {
    workspaces = [
      { id: 'ws-1', name: 'Engineering', slug: 'engineering', icon: 'code' },
      { id: 'ws-2', name: 'DevOps', slug: 'devops', icon: 'server' },
    ];
    projects = [
      { id: 'p-1', workspaceId: 'ws-1', name: 'SQL Optimizer', color: '#D97757' },
      {
        id: 'p-2',
        workspaceId: 'ws-2',
        name: 'devorbit',
        color: '#16A34A',
        claudeProjectUrl:
          'https://claude.ai/project/01a0af17-b929-753f-a837-7112e5e1bac1',
      },
    ];
    assignments = [{ projectId: 'p-2', userId: 'emp-1' }];
    auditLogs = [];

    const wsRepo: WorkspaceRepository = {
      async listAllWithProjects(): Promise<WorkspaceWithProjects[]> {
        return workspaces.map((w) => ({
          ...w,
          projects: projects.filter((p) => p.workspaceId === w.id),
        }));
      },
      async listAssignedWithProjects(userId): Promise<WorkspaceWithProjects[]> {
        const assignedIds = new Set(
          assignments.filter((a) => a.userId === userId).map((a) => a.projectId),
        );
        return workspaces
          .map((w) => ({
            ...w,
            projects: projects.filter(
              (p) => p.workspaceId === w.id && assignedIds.has(p.id),
            ),
          }))
          .filter((w) => w.projects.length > 0);
      },
      async findWorkspaceById(id) {
        return workspaces.find((w) => w.id === id) ?? null;
      },
      async findProjectById(id) {
        return projects.find((p) => p.id === id) ?? null;
      },
      async createWorkspace(data) {
        const created: Workspace = { id: `ws-${workspaces.length + 1}`, ...data };
        workspaces.push(created);
        return created;
      },
      async createProject(data) {
        const created: Project = { id: `p-${projects.length + 1}`, ...data };
        projects.push(created);
        return created;
      },
      async listProjectAssignments(projectId): Promise<ProjectAssignmentSummary[]> {
        return assignments
          .filter((a) => a.projectId === projectId)
          .map((a, idx) => ({
            id: `asg-${idx}`,
            projectId,
            user: {
              id: a.userId,
              name: 'Employee',
              email: 'employee@company.com',
              role: 'EMPLOYEE',
            },
            createdAt: new Date().toISOString(),
          }));
      },
      async assignUserToProject(projectId, userId) {
        assignments.push({ projectId, userId });
        return {
          id: `asg-${assignments.length}`,
          projectId,
          user: {
            id: userId,
            name: 'Employee',
            email: 'employee@company.com',
            role: 'EMPLOYEE',
          },
          createdAt: new Date().toISOString(),
        };
      },
      async unassignUserFromProject(projectId, userId) {
        const before = assignments.length;
        assignments = assignments.filter(
          (a) => !(a.projectId === projectId && a.userId === userId),
        );
        return assignments.length < before;
      },
      async deleteWorkspace(id) {
        const before = workspaces.length;
        workspaces = workspaces.filter((w) => w.id !== id);
        projects = projects.filter((p) => p.workspaceId !== id);
        assignments = assignments.filter(
          (a) => projects.some((p) => p.id === a.projectId),
        );
        return workspaces.length < before;
      },
      async deleteProject(id) {
        const before = projects.length;
        projects = projects.filter((p) => p.id !== id);
        assignments = assignments.filter((a) => a.projectId !== id);
        return projects.length < before;
      },
    };

    const usersRepo: UserRepository = {
      async findByEmail(email) {
        if (email.toLowerCase() === 'taken@company.com') {
          return {
            id: 'emp-2',
            name: 'Taken',
            email: 'taken@company.com',
            passwordHash: 'hash',
            role: 'EMPLOYEE',
            isActive: true,
          };
        }
        return null;
      },
      async findById(id): Promise<UserRecord | null> {
        if (id === 'emp-1') {
          return {
            id: 'emp-1',
            name: 'Employee',
            email: 'employee@company.com',
            passwordHash: 'hash',
            role: 'EMPLOYEE',
            isActive: true,
          };
        }
        return null;
      },
      async listAllActive() {
        return [];
      },
      async listAllUsers() {
        return [];
      },
      async create(input) {
        return { id: 'new', ...input, isActive: true };
      },
      async update(id, input) {
        return {
          id,
          name: input.name ?? 'Employee',
          email: (input.email ?? 'employee@company.com').toLowerCase(),
          role: input.role ?? 'EMPLOYEE',
          isActive: input.isActive ?? true,
        };
      },
    };

    const auditRepo: AuditLogRepository = {
      async record(input) {
        auditLogs.push(input);
        return { id: `log-${auditLogs.length}` };
      },
      async findEarliestEventId() {
        return null;
      },
    };

    service = new WorkspaceService(wsRepo, usersRepo, auditRepo);
  });

  it('returns all workspaces for ADMIN and only assigned projects for EMPLOYEE', async () => {
    const adminView = await service.listWorkspacesForUser('admin-1', 'ADMIN');
    expect(adminView).toHaveLength(2);

    const empView = await service.listWorkspacesForUser('emp-1', 'EMPLOYEE');
    expect(empView).toHaveLength(1);
    expect(empView[0]?.name).toBe('DevOps');
    expect(empView[0]?.projects).toHaveLength(1);
    expect(empView[0]?.projects[0]?.name).toBe('devorbit');
  });

  it('records audit logs when creating a workspace or project', async () => {
    const ws = await service.createWorkspace('admin-1', {
      name: 'Security',
      icon: 'shield',
    });
    const proj = await service.createProject('admin-1', {
      workspaceId: ws.id,
      name: 'SOC2',
      color: '#D97757',
    });

    expect(proj.workspaceId).toBe(ws.id);
    expect(auditLogs.map((l) => l.action)).toEqual([
      'WORKSPACE_CREATED',
      'PROJECT_CREATED',
    ]);
  });

  it('deletes workspace and project with audit logs', async () => {
    await service.deleteProject('admin-1', 'p-2');
    expect(projects.some((p) => p.id === 'p-2')).toBe(false);
    expect(auditLogs.some((l) => l.action === 'PROJECT_DELETED')).toBe(true);

    await service.deleteWorkspace('admin-1', 'ws-1');
    expect(workspaces.some((w) => w.id === 'ws-1')).toBe(false);
    expect(projects.some((p) => p.workspaceId === 'ws-1')).toBe(false);
    expect(auditLogs.some((l) => l.action === 'WORKSPACE_DELETED')).toBe(true);
  });

  it('throws NotFoundError when deleting missing workspace or project', async () => {
    await expect(
      service.deleteWorkspace('admin-1', 'missing-ws'),
    ).rejects.toThrow(NotFoundError);
    await expect(
      service.deleteProject('admin-1', 'missing-proj'),
    ).rejects.toThrow(NotFoundError);
  });

  it('throws NotFoundError when assigning to missing project or user', async () => {
    await expect(
      service.assignUserToProject('admin-1', 'missing-proj', 'emp-1'),
    ).rejects.toThrow(NotFoundError);

    await expect(
      service.assignUserToProject('admin-1', 'p-1', 'missing-user'),
    ).rejects.toThrow(NotFoundError);
  });

  it('updates employee details, records audit log, and rejects duplicate emails', async () => {
    const updated = await service.updateUser('admin-1', 'emp-1', {
      name: 'Updated Employee',
      isActive: false,
    });
    expect(updated.name).toBe('Updated Employee');
    expect(updated.isActive).toBe(false);
    expect(auditLogs.some((l) => l.action === 'USER_UPDATED')).toBe(true);

    await expect(
      service.updateUser('admin-1', 'emp-1', { email: 'taken@company.com' }),
    ).rejects.toThrow(ConflictError);

    await expect(
      service.updateUser('admin-1', 'missing-emp', { name: 'X' }),
    ).rejects.toThrow(NotFoundError);
  });
});
