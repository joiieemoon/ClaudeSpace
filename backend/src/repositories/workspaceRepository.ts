import type {
  Project,
  ProjectAssignmentSummary,
  Workspace,
  WorkspaceWithProjects,
} from '@claude-workspace/shared';
import { prisma } from '../lib/prisma.js';

export interface CreateWorkspaceData {
  name: string;
  slug: string;
  description?: string;
  icon: string;
}

export interface CreateProjectData {
  workspaceId: string;
  name: string;
  description?: string;
  color: string;
  claudeProjectUrl?: string;
}

export interface WorkspaceRepository {
  listAllWithProjects(): Promise<WorkspaceWithProjects[]>;
  listAssignedWithProjects(userId: string): Promise<WorkspaceWithProjects[]>;
  findWorkspaceById(id: string): Promise<Workspace | null>;
  findProjectById(id: string): Promise<Project | null>;
  createWorkspace(data: CreateWorkspaceData): Promise<Workspace>;
  createProject(data: CreateProjectData): Promise<Project>;
  listProjectAssignments(projectId: string): Promise<ProjectAssignmentSummary[]>;
  assignUserToProject(
    projectId: string,
    userId: string,
    assignedById: string,
  ): Promise<ProjectAssignmentSummary>;
  unassignUserFromProject(projectId: string, userId: string): Promise<boolean>;
  deleteWorkspace(id: string): Promise<boolean>;
  deleteProject(id: string): Promise<boolean>;
}

function mapProject(p: {
  id: string;
  workspaceId: string;
  name: string;
  description: string | null;
  color: string;
  claudeProjectUrl: string | null;
}): Project {
  return {
    id: p.id,
    workspaceId: p.workspaceId,
    name: p.name,
    ...(p.description ? { description: p.description } : {}),
    color: p.color,
    claudeProjectUrl: p.claudeProjectUrl,
  };
}

export const prismaWorkspaceRepository: WorkspaceRepository = {
  async listAllWithProjects() {
    const rows = await prisma.workspace.findMany({
      orderBy: { createdAt: 'asc' },
      include: {
        projects: {
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    return rows.map((w) => ({
      id: w.id,
      name: w.name,
      slug: w.slug,
      ...(w.description ? { description: w.description } : {}),
      icon: w.icon,
      projects: w.projects.map(mapProject),
    }));
  },

  async listAssignedWithProjects(userId) {
    const rows = await prisma.workspace.findMany({
      where: {
        projects: {
          some: {
            assignments: {
              some: { userId },
            },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
      include: {
        projects: {
          where: {
            assignments: {
              some: { userId },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    return rows.map((w) => ({
      id: w.id,
      name: w.name,
      slug: w.slug,
      ...(w.description ? { description: w.description } : {}),
      icon: w.icon,
      projects: w.projects.map(mapProject),
    }));
  },

  async findWorkspaceById(id) {
    const w = await prisma.workspace.findUnique({ where: { id } });
    if (!w) return null;
    return {
      id: w.id,
      name: w.name,
      slug: w.slug,
      ...(w.description ? { description: w.description } : {}),
      icon: w.icon,
    };
  },

  async findProjectById(id) {
    const p = await prisma.project.findUnique({ where: { id } });
    return p ? mapProject(p) : null;
  },

  async createWorkspace(data) {
    const w = await prisma.workspace.create({
      data: {
        name: data.name,
        slug: data.slug,
        description: data.description ?? null,
        icon: data.icon,
      },
    });
    return {
      id: w.id,
      name: w.name,
      slug: w.slug,
      ...(w.description ? { description: w.description } : {}),
      icon: w.icon,
    };
  },

  async createProject(data) {
    const p = await prisma.project.create({
      data: {
        workspaceId: data.workspaceId,
        name: data.name,
        description: data.description ?? null,
        color: data.color,
        claudeProjectUrl: data.claudeProjectUrl ?? null,
      },
    });
    return mapProject(p);
  },

  async listProjectAssignments(projectId) {
    const rows = await prisma.projectAssignment.findMany({
      where: { projectId },
      orderBy: { createdAt: 'asc' },
      include: {
        user: {
          select: { id: true, name: true, email: true, role: true },
        },
      },
    });

    return rows.map((r) => ({
      id: r.id,
      projectId: r.projectId,
      user: r.user,
      createdAt: r.createdAt.toISOString(),
    }));
  },

  async assignUserToProject(projectId, userId, assignedById) {
    const row = await prisma.projectAssignment.upsert({
      where: {
        projectId_userId: { projectId, userId },
      },
      update: {},
      create: {
        projectId,
        userId,
        assignedById,
      },
      include: {
        user: {
          select: { id: true, name: true, email: true, role: true },
        },
      },
    });

    return {
      id: row.id,
      projectId: row.projectId,
      user: row.user,
      createdAt: row.createdAt.toISOString(),
    };
  },

  async unassignUserFromProject(projectId, userId) {
    const result = await prisma.projectAssignment.deleteMany({
      where: { projectId, userId },
    });
    return result.count > 0;
  },

  async deleteWorkspace(id) {
    const result = await prisma.workspace.deleteMany({ where: { id } });
    return result.count > 0;
  },

  async deleteProject(id) {
    const result = await prisma.project.deleteMany({ where: { id } });
    return result.count > 0;
  },
};
