import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient, Role } from '@prisma/client';

const prisma = new PrismaClient();

const ADMIN_EMAIL = 'shubham@claudespace.com';
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? 'Shubham@Moon2026';

// Demo data created by seed.ts — removed so the workspace list matches the real
// Claude project list instead of showing placeholder content.
const DEMO_WORKSPACE_SLUGS = ['devops-cloud', 'research-development', 'engineering'];
const DEMO_USER_EMAILS = [
  'admin@company.com',
  'devops@company.com',
  'rnd@company.com',
  'qa@company.com',
  'employee@company.com',
];

interface SeedProject {
  key: string;
  name: string;
  color: string;
  description: string;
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
      },
      {
        key: 'devops-4-yash',
        name: 'DevOps 4 - Yash',
        color: '#16A34A',
        description: 'DevOps pod 4',
      },
    ],
  },
  {
    name: 'Claude Space',
    slug: 'claude-space',
    icon: 'layers',
    description: 'Shared and personal Claude projects',
    projects: [
      {
        key: 'jainils-claude-space',
        name: "Jainil's Claude space",
        color: '#D97757',
        description: "Jainil's personal Claude project",
      },
      {
        key: 'sj',
        name: 'SJ',
        color: '#8B5CF6',
        description: 'SJ project',
      },
    ],
  },
];

async function main(): Promise<void> {
  // 1. Admin account first, so access never depends on the cleanup below.
  const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 12);
  const admin = await prisma.user.upsert({
    where: { email: ADMIN_EMAIL },
    update: {
      name: 'Shubham',
      passwordHash,
      role: Role.ADMIN,
      isActive: true,
    },
    create: {
      name: 'Shubham',
      email: ADMIN_EMAIL,
      passwordHash,
      role: Role.ADMIN,
    },
  });
  console.log(`Admin ready: ${admin.email}`);

  // 2. Settings row the app reads at login.
  await prisma.appSettings.upsert({
    where: { id: 'default' },
    update: {},
    create: { id: 'default' },
  });

  // 3. Workspaces + projects mirrored from the Claude project list.
  for (const workspace of LAYOUT) {
    const row = await prisma.workspace.upsert({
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
      const created = await prisma.project.upsert({
        where: { id: `seed-${project.key}` },
        update: {
          workspaceId: row.id,
          name: project.name,
          color: project.color,
          description: project.description,
        },
        create: {
          id: `seed-${project.key}`,
          workspaceId: row.id,
          name: project.name,
          color: project.color,
          description: project.description,
        },
      });

      await prisma.projectAssignment.upsert({
        where: {
          projectId_userId: { projectId: created.id, userId: admin.id },
        },
        update: {},
        create: {
          projectId: created.id,
          userId: admin.id,
          assignedById: admin.id,
        },
      });
    }
  }

  // 4. Drop the placeholder demo content.
  const removedWorkspaces = await prisma.workspace.deleteMany({
    where: { slug: { in: DEMO_WORKSPACE_SLUGS } },
  });
  const removedUsers = await prisma.user.deleteMany({
    where: { email: { in: DEMO_USER_EMAILS } },
  });
  console.log(
    `Removed ${removedWorkspaces.count} demo workspaces and ${removedUsers.count} demo users`,
  );

  // 5. Report the final shape of the account.
  const workspaces = await prisma.workspace.findMany({
    include: { projects: { orderBy: { createdAt: 'asc' } } },
    orderBy: { createdAt: 'asc' },
  });

  console.log('\nWorkspace layout:');
  for (const w of workspaces) {
    console.log(`  ${w.name} (${w.projects.length} project(s))`);
    for (const p of w.projects) {
      console.log(`    - ${p.name}`);
    }
  }
  console.log(`\nTotal: ${workspaces.length} workspaces`);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
