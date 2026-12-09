import type { Project, Role } from '@claude-workspace/shared';

export interface RouteAccessResult {
  allowed: boolean;
  redirectUrl: string | null;
  reason?: string;
  isClaudeAccountMismatch?: boolean;
}

export function extractProjectId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.hostname !== 'claude.ai') {
      return null;
    }
    const match = /^\/(?:code\/)?project\/([a-zA-Z0-9_-]+)/.exec(parsed.pathname);
    return match?.[1] ?? null;
  } catch {
    return null;
  }
}

export function isRouteAllowedForUser(
  currentUrl: string,
  role: Role,
  assignedProjects: Project[],
  preferredProjectId?: string,
): RouteAccessResult {
  if (role === 'ADMIN') {
    return { allowed: true, redirectUrl: null };
  }

  const preferredProject = preferredProjectId
    ? assignedProjects.find((p) => p.id === preferredProjectId && p.claudeProjectUrl)
    : undefined;
  const fallbackUrl =
    preferredProject?.claudeProjectUrl ??
    assignedProjects.find((p) => Boolean(p.claudeProjectUrl))?.claudeProjectUrl ??
    'https://claude.ai/new';

  let pathname = '';
  let parsed: URL;
  try {
    parsed = new URL(currentUrl);
    if (parsed.hostname !== 'claude.ai') {
      return { allowed: true, redirectUrl: null };
    }
    pathname = parsed.pathname;
  } catch {
    return { allowed: true, redirectUrl: null };
  }

  if (
    pathname === '/projects/no-permission' ||
    pathname.startsWith('/projects/no-permission/') ||
    pathname === '/permission' ||
    pathname.startsWith('/permission/')
  ) {
    const failedProjectId = parsed.searchParams.get('project');
    const isAssignedInManager = Boolean(
      failedProjectId &&
        assignedProjects.some(
          (p) =>
            p.claudeProjectUrl &&
            extractProjectId(p.claudeProjectUrl) === failedProjectId,
        ),
    );
    const alternative =
      assignedProjects.find(
        (p) =>
          Boolean(p.claudeProjectUrl) &&
          (!failedProjectId ||
            extractProjectId(p.claudeProjectUrl!) !== failedProjectId),
      )?.claudeProjectUrl ?? null;

    if (isAssignedInManager && !alternative) {
      return {
        allowed: false,
        redirectUrl: null,
        isClaudeAccountMismatch: true,
        reason:
          'Your Workspace Manager account has access to this project, but the Claude account signed into this browser does not. Switch your Chrome profile / Claude login, or sign out of Workspace Manager.',
      };
    }

    return {
      allowed: false,
      redirectUrl: alternative ?? fallbackUrl,
      reason: 'You do not have access to this project in your current Claude account.',
    };
  }

  if (pathname === '/projects' || pathname.startsWith('/projects/')) {
    return {
      allowed: false,
      redirectUrl: fallbackUrl,
      reason: 'All-projects directory is restricted to your assigned workspace.',
    };
  }

  const currentProjectId = extractProjectId(currentUrl);
  if (currentProjectId) {
    const isAssigned = assignedProjects.some((project) => {
      if (!project.claudeProjectUrl) return false;
      return extractProjectId(project.claudeProjectUrl) === currentProjectId;
    });

    if (!isAssigned) {
      return {
        allowed: false,
        redirectUrl: fallbackUrl,
        reason: 'This Claude project is not assigned to your account.',
      };
    }
  }

  return { allowed: true, redirectUrl: null };
}
