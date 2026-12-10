import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient, Role } from '@prisma/client';

const prisma = new PrismaClient();

// Real accounts. Each person gets their own simple password, read from a
// SEED_* env var when provided; these defaults are what the team receives.
interface SeedUser {
  email: string;
  name: string;
  role: Role;
  password: string;
}

const USERS: SeedUser[] = [
  {
    email: 'shubham@moontechnolabs.com',
    name: 'Shubham',
    role: Role.ADMIN,
    password: process.env.SEED_PASSWORD_SHUBHAM ?? 'Otter-Brick-9042',
  },
  {
    email: 'yash.p@moontechnolabs.com',
    name: 'Yash P',
    role: Role.EMPLOYEE,
    password: process.env.SEED_PASSWORD_YASH ?? 'Violet-Crane-5370',
  },
  {
    email: 'akshay@moontechnolabs.com',
    name: 'Akshay',
    role: Role.EMPLOYEE,
    password: process.env.SEED_PASSWORD_AKSHAY ?? 'Pilot-Mango-2836',
  },
  {
    email: 'jainil@moontechnolabs.com',
    name: 'Jainil',
    role: Role.EMPLOYEE,
    password: process.env.SEED_PASSWORD_JAINIL ?? 'Cedar-Frost-7149',
  },
];

interface SeedProject {
  key: string;
  name: string;
  color: string;
  description: string;
  claudeProjectUrl: string;
  ownerEmail: string;
}

interface SeedWorkspace {
  name: string;
  slug: string;
  icon: string;
  description: string;
  projects: SeedProject[];
}

const LAYOUT: SeedWorkspace[] = [
  {
    name: 'DevOps',
    slug: 'devops',
    icon: 'server',
    description: 'DevOps pods and deployment tracks',
    projects: [
      {
        key: 'devops-3-axay',
        name: 'DevOps 3 - Axay',
        color: '#2F6FED',
        description: 'DevOps pod 3',
        claudeProjectUrl:
          'https://claude.ai/project/01a20714-21eb-7078-8093-7edfecdb782d',
        ownerEmail: 'akshay@moontechnolabs.com',
      },
      {
        key: 'devops-4-yash',
        name: 'DevOps 4 - Yash',
        color: '#16A34A',
        description: 'DevOps pod 4',
        claudeProjectUrl:
          'https://claude.ai/project/01a20cb3-a981-75c6-a16a-0ad068b3c87d',
        ownerEmail: 'yash.p@moontechnolabs.com',
      },
    ],
  },
  {
    name: 'Claude Space',
    slug: 'claude-space',
    icon: 'layers',
    description: 'Shared Claude projects',
    projects: [
      {
        key: 'jainils-claude-space',
        name: "Jainil's Claude space",
        color: '#D97757',
        description: "Jainil's Claude project",
        claudeProjectUrl:
          'https://claude.ai/code/project/chan_01Ah7u3jf9KE53WGJXKZC49w',
        ownerEmail: 'jainil@moontechnolabs.com',
      },
      {
        key: 'sj',
        name: 'SJ',
        color: '#8B5CF6',
        description: 'SJ project',
        claudeProjectUrl:
          'https://claude.ai/project/01a20716-2a18-733b-9291-d6b9e7d78c29',
        ownerEmail: 'shubham@moontechnolabs.com',
      },
    ],
  },
];

// Accounts and demo content from earlier seeds that must not stay live.
const RETIRED_EMAILS = [
  'shubham@claudespace.com',
  'admin@company.com',
  'devops@company.com',
  'rnd@company.com',
  'qa@company.com',
  'employee@company.com',
];
const RETIRED_WORKSPACE_SLUGS = ['devops-cloud', 'research-development', 'engineering'];

async function main(): Promise<void> {
  // 1. Accounts first, so access never depends on the cleanup below.
  const usersByEmail = new Map<string, { id: string; email: string; role: Role }>();
  for (const user of USERS) {
    const passwordHash = await bcrypt.hash(user.password, 12);
    const row = await prisma.user.upsert({
      where: { email: user.email },
      update: {
        name: user.name,
        passwordHash,
        role: user.role,
        isActive: true,
      },
      create: {
        name: user.name,
        email: user.email,
        passwordHash,
        role: user.role,
      },
    });
    usersByEmail.set(user.email, { id: row.id, email: row.email, role: row.role });
    console.log(`User ready: ${row.email} (${row.role})`);
  }

  await prisma.appSettings.upsert({
    where: { id: 'default' },
    update: {},
    create: { id: 'default' },
  });

  // 2. Workspaces + projects + strict one-owner assignments.
  for (const workspace of LAYOUT) {
    const ws = await prisma.workspace.upsert({
      where: { slug: workspace.slug },
      update: {
        name: workspace.name,
        icon: workspace.icon,
        description: workspace.description,
      },
      create: {
        name: workspace.name,
        slug: workspace.slug,
        icon: workspace.icon,
        description: workspace.description,
      },
    });

    for (const project of workspace.projects) {
      const owner = usersByEmail.get(project.ownerEmail);
      if (!owner) {
        throw new Error(`Owner ${project.ownerEmail} was not created`);
      }

      const row = await prisma.project.upsert({
        where: { id: `seed-${project.key}` },
        update: {
          workspaceId: ws.id,
          name: project.name,
          color: project.color,
          description: project.description,
          claudeProjectUrl: project.claudeProjectUrl,
        },
        create: {
          id: `seed-${project.key}`,
          workspaceId: ws.id,
          name: project.name,
          color: project.color,
          description: project.description,
          claudeProjectUrl: project.claudeProjectUrl,
        },
      });

      // Exactly one employee owns a project: drop every other assignment.
      await prisma.projectAssignment.deleteMany({
        where: { projectId: row.id, userId: { not: owner.id } },
      });
      await prisma.projectAssignment.upsert({
        where: { projectId_userId: { projectId: row.id, userId: owner.id } },
        update: {},
        create: {
          projectId: row.id,
          userId: owner.id,
          assignedById: owner.id,
        },
      });
    }
  }

  // 3. Retire old demo accounts and placeholder workspaces.
  const removedWorkspaces = await prisma.workspace.deleteMany({
    where: { slug: { in: RETIRED_WORKSPACE_SLUGS } },
  });
  const removedUsers = await prisma.user.deleteMany({
    where: { email: { in: RETIRED_EMAILS } },
  });
  console.log(
    `Removed ${removedWorkspaces.count} retired workspaces and ${removedUsers.count} retired users`,
  );

  // 4. Report the final shape, per user.
  const workspaces = await prisma.workspace.findMany({
    include: {
      projects: {
        orderBy: { createdAt: 'asc' },
        include: {
          assignments: { include: { user: { select: { email: true } } } },
        },
      },
    },
    orderBy: { createdAt: 'asc' },
  });

  console.log('\nFinal layout:');
  for (const w of workspaces) {
    console.log(`  ${w.name}`);
    for (const p of w.projects) {
      const owners = p.assignments.map((a) => a.user.email).join(', ') || '(unassigned)';
      console.log(`    - ${p.name}  ->  ${owners}`);
    }
  }
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
