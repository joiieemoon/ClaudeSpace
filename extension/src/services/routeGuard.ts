import type { Project, Role } from '@claude-workspace/shared';

export type RouteBlockKind = 'project' | 'new-chat' | 'claude-account-mismatch';

export interface RouteAccessResult {
  allowed: boolean;
  redirectUrl: string | null;
  reason?: string;
  isClaudeAccountMismatch?: boolean;
  /** Lets the UI pick the right wording for the full-screen block. */
  blockKind?: RouteBlockKind;
  /** Project whose page the "go to your project" button points at. */
  redirectProjectId?: string | null;
}

/**
 * Routes that start a chat with no project attached. Chats created there are
 * invisible to the rest of the team, so employees are kept inside their project.
 * Only `/new` is listed on purpose: `/` redirects there anyway, and `/chat/:id`
 * may already belong to an assigned project chat.
 */
const NEW_CHAT_PATHS = new Set(['/new', '/new/']);

/** Claude may carry the project through any of these query keys. */
const PROJECT_HINT_PARAMS = ['project', 'projectId', 'project_id', 'projectSlug'];

function normalizeToken(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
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

export function isNewChatUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.hostname !== 'claude.ai') return false;
    return NEW_CHAT_PATHS.has(parsed.pathname);
  } catch {
    return false;
  }
}

function readProjectHint(parsed: URL): string | null {
  for (const key of PROJECT_HINT_PARAMS) {
    const value = parsed.searchParams.get(key);
    if (value && value.trim()) return value.trim();
  }
  return null;
}

/**
 * Claude identifies the project in a query string either by id or by a
 * slug built from its name, so compare loosely ("DevOps 3 - Axay" matches
 * "devops-3-axay" and "01a20714-21eb-..." matches "01a2071421eb...").
 */
function matchesProject(project: Project, hint: string): boolean {
  const wanted = normalizeToken(hint);
  if (!wanted) return false;
  const projectId = project.claudeProjectUrl
    ? extractProjectId(project.claudeProjectUrl)
    : null;
  return [project.id, project.name, projectId ?? ''].some(
    (candidate) => candidate !== '' && normalizeToken(candidate) === wanted,
  );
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
  const fallbackProject =
    preferredProject ?? assignedProjects.find((p) => Boolean(p.claudeProjectUrl));
  // Never send the user to a new-chat page: that route is blocked too, which
  // would trap them in a loop.
  const fallbackUrl = fallbackProject?.claudeProjectUrl ?? null;
  const redirectProjectId = fallbackProject?.id ?? null;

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
        blockKind: 'claude-account-mismatch',
        reason:
          'Your Workspace Manager account has access to this project, but the Claude account signed into this browser does not. Switch your Chrome profile / Claude login, or sign out of Workspace Manager.',
      };
    }

    return {
      allowed: false,
      redirectUrl: alternative ?? fallbackUrl,
      blockKind: 'project',
      redirectProjectId,
      reason: 'You do not have access to this project in your current Claude account.',
    };
  }

  if (pathname === '/projects' || pathname.startsWith('/projects/')) {
    return {
      allowed: false,
      redirectUrl: fallbackUrl,
      blockKind: 'project',
      redirectProjectId,
      reason: 'All-projects directory is restricted to your assigned workspace.',
    };
  }

  // Chats must be started inside the assigned project so they stay visible to
  // the team. A project-scoped new chat is allowed; a bare one is blocked.
  if (NEW_CHAT_PATHS.has(pathname)) {
    const projectHint = readProjectHint(parsed);

    if (projectHint) {
      const scopedProject = assignedProjects.find((p) => matchesProject(p, projectHint));
      if (scopedProject?.claudeProjectUrl) {
        return { allowed: true, redirectUrl: null };
      }
      return {
        allowed: false,
        redirectUrl: fallbackUrl,
        blockKind: 'project',
        redirectProjectId,
        reason: 'That chat belongs to a project that is not assigned to your account.',
      };
    }

    return {
      allowed: false,
      redirectUrl: fallbackUrl,
      blockKind: 'new-chat',
      redirectProjectId,
      reason: fallbackUrl
        ? 'This page starts a chat that is not part of your project, so your team cannot see it. Open your project and start the chat from there.'
        : 'No project has been assigned to your account yet. Ask your admin to assign one.',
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
        blockKind: 'project',
        redirectProjectId,
        reason: 'This Claude project is not assigned to your account.',
      };
    }
  }

  return { allowed: true, redirectUrl: null };
}
