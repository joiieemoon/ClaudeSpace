import type {
  Project,
  SavedChatRef,
  UserSummary,
  Workspace,
} from '@claude-workspace/shared';

export const MOCK_USER: UserSummary = {
  id: 'usr-demo-1',
  name: 'Jainil (Demo)',
  email: 'jainil@company.com',
  role: 'ADMIN',
};

export const MOCK_WORKSPACES: Workspace[] = [
  {
    id: 'ws-eng',
    name: 'Engineering',
    slug: 'engineering',
    description: 'Core product engineering & architecture',
    icon: 'code',
  },
  {
    id: 'ws-devops',
    name: 'DevOps & Cloud',
    slug: 'devops',
    description: 'Infrastructure, CI/CD, and incident playbooks',
    icon: 'server',
  },
  {
    id: 'ws-product',
    name: 'Product Design',
    slug: 'product-design',
    description: 'Specs, UX copy, and release notes',
    icon: 'layers',
  },
];

export const MOCK_PROJECTS: Project[] = [
  {
    id: 'proj-sql',
    workspaceId: 'ws-eng',
    name: 'SQL Optimizer',
    description: 'Query tuning and PostgreSQL index reviews',
    color: '#D97757',
  },
  {
    id: 'proj-ext',
    workspaceId: 'ws-eng',
    name: 'Workspace Extension',
    description: 'MV3 architecture and Shadow DOM UI',
    color: '#2F6FED',
  },
  {
    id: 'proj-k8s',
    workspaceId: 'ws-devops',
    name: 'Cluster Upgrades',
    description: 'EKS & Terraform rollout checklists',
    color: '#16A34A',
  },
  {
    id: 'proj-ci',
    workspaceId: 'ws-devops',
    name: 'CI Pipeline Speedup',
    description: 'GitHub Actions caching & matrix jobs',
    color: '#9333EA',
  },
  {
    id: 'proj-ux',
    workspaceId: 'ws-product',
    name: 'Onboarding Flow',
    description: 'New user activation & empty states',
    color: '#EA580C',
  },
];

export const MOCK_SAVED_CHATS: SavedChatRef[] = [
  {
    id: 'chat-1',
    projectId: 'proj-sql',
    title: 'SQL Optimizer — Query analysis',
    url: 'https://claude.ai/chat/11111111-1111-4111-8111-111111111111',
    isPinned: true,
    updatedAt: '2026-12-04T09:30:00.000Z',
  },
  {
    id: 'chat-2',
    projectId: 'proj-sql',
    title: 'Composite index strategy for audit_logs',
    url: 'https://claude.ai/chat/22222222-2222-4222-8222-222222222222',
    isPinned: true,
    updatedAt: '2026-12-03T16:15:00.000Z',
  },
  {
    id: 'chat-3',
    projectId: 'proj-ext',
    title: 'Shadow DOM Tailwind v4 isolation notes',
    url: 'https://claude.ai/chat/33333333-3333-4333-8333-333333333333',
    isPinned: true,
    updatedAt: '2026-12-03T11:00:00.000Z',
  },
  {
    id: 'chat-4',
    projectId: 'proj-k8s',
    title: 'Zero-downtime PostgreSQL migration plan',
    url: 'https://claude.ai/chat/44444444-4444-4444-8444-444444444444',
    isPinned: true,
    updatedAt: '2026-12-02T14:45:00.000Z',
  },
  {
    id: 'chat-5',
    projectId: 'proj-ux',
    title: 'Empty state copy variations',
    url: 'https://claude.ai/chat/55555555-5555-4555-8555-555555555555',
    isPinned: false,
    updatedAt: '2026-12-01T10:20:00.000Z',
  },
];
