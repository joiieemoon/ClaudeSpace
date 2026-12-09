import { describe, expect, it } from 'vitest';
import type { Project } from '@claude-workspace/shared';
import { isRouteAllowedForUser } from './routeGuard';

const DEVORBIT_PROJECT: Project = {
  id: 'seed-proj-devorbit',
  workspaceId: 'ws-devops',
  name: 'devorbit',
  color: '#16A34A',
  claudeProjectUrl:
    'https://claude.ai/project/01a0af17-b929-753f-a837-7112e5e1bac1',
};

const RND_PROJECT: Project = {
  id: 'seed-proj-rnd',
  workspaceId: 'ws-rnd',
  name: 'R&D project',
  color: '#D97757',
  claudeProjectUrl:
    'https://claude.ai/project/01a08f11-0101-70f6-b201-42c9d6aaa0fc',
};

const CODE_PROJECT: Project = {
  id: 'seed-proj-code',
  workspaceId: 'ws-claude-space',
  name: "Jainil's Claude space",
  color: '#D97757',
  claudeProjectUrl:
    'https://claude.ai/code/project/chan_01Ah7u3jf9KE53WGJXKZC49w',
};

const QA_PROJECT: Project = {
  id: 'seed-proj-qa',
  workspaceId: 'ws-eng',
  name: 'QA & Automation',
  color: '#2F6FED',
  claudeProjectUrl:
    'https://claude.ai/project/019fcc77-532b-72c6-aa8d-910c5728d5aa',
};

describe('isRouteAllowedForUser', () => {
  it('allows ADMIN on any route including /projects and any project URL', () => {
    expect(
      isRouteAllowedForUser('https://claude.ai/projects', 'ADMIN', [DEVORBIT_PROJECT])
        .allowed,
    ).toBe(true);
    expect(
      isRouteAllowedForUser(RND_PROJECT.claudeProjectUrl!, 'ADMIN', [DEVORBIT_PROJECT])
        .allowed,
    ).toBe(true);
  });

  it('allows EMPLOYEE on their assigned project route (including query/subpaths)', () => {
    expect(
      isRouteAllowedForUser(
        `${DEVORBIT_PROJECT.claudeProjectUrl}?tab=files`,
        'EMPLOYEE',
        [DEVORBIT_PROJECT],
      ).allowed,
    ).toBe(true);
  });

  it('blocks DevOps EMPLOYEE from /projects, /permission, R&D, and QA and provides devorbit redirect', () => {
    for (const blockedUrl of [
      'https://claude.ai/projects',
      'https://claude.ai/projects/',
      'https://claude.ai/projects/no-permission?project=019fcc77-532b-72c6-aa8d-910c5728d5aa&not_found=1',
      'https://claude.ai/permission?project=019fcc77-532b-72c6-aa8d-910c5728d5aa&not_found=1',
      RND_PROJECT.claudeProjectUrl!,
      QA_PROJECT.claudeProjectUrl!,
    ]) {
      const res = isRouteAllowedForUser(blockedUrl, 'EMPLOYEE', [DEVORBIT_PROJECT]);
      expect(res.allowed).toBe(false);
      expect(res.redirectUrl).toBe(DEVORBIT_PROJECT.claudeProjectUrl);
    }
  });

  it('blocks R&D and QA EMPLOYEEs from other projects and redirects to their own', () => {
    const rndCheck = isRouteAllowedForUser(
      DEVORBIT_PROJECT.claudeProjectUrl!,
      'EMPLOYEE',
      [RND_PROJECT],
    );
    expect(rndCheck.allowed).toBe(false);
    expect(rndCheck.redirectUrl).toBe(RND_PROJECT.claudeProjectUrl);

    const qaCheck = isRouteAllowedForUser(
      'https://claude.ai/projects',
      'EMPLOYEE',
      [QA_PROJECT],
    );
    expect(qaCheck.allowed).toBe(false);
    expect(qaCheck.redirectUrl).toBe(QA_PROJECT.claudeProjectUrl);
  });

  it('handles claude.ai/code/project URLs for employees', () => {
    const own = isRouteAllowedForUser(
      `${CODE_PROJECT.claudeProjectUrl}?tab=artifacts`,
      'EMPLOYEE',
      [CODE_PROJECT],
    );
    expect(own.allowed).toBe(true);

    const other = isRouteAllowedForUser(
      CODE_PROJECT.claudeProjectUrl!,
      'EMPLOYEE',
      [DEVORBIT_PROJECT],
    );
    expect(other.allowed).toBe(false);
    expect(other.redirectUrl).toBe(DEVORBIT_PROJECT.claudeProjectUrl);
  });

  it('detects Claude account mismatch when assigned project hits /projects/no-permission', () => {
    const mismatch = isRouteAllowedForUser(
      'https://claude.ai/projects/no-permission?project=019fcc77-532b-72c6-aa8d-910c5728d5aa&not_found=1',
      'EMPLOYEE',
      [QA_PROJECT],
    );
    expect(mismatch.allowed).toBe(false);
    expect(mismatch.isClaudeAccountMismatch).toBe(true);
    expect(mismatch.redirectUrl).toBeNull();
  });
});
