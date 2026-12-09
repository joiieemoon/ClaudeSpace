import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient, Role } from '@prisma/client';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const commonHash = await bcrypt.hash('12345', 12);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@company.com' },
    update: { passwordHash: commonHash },
    create: {
      name: 'Admin User',
      email: 'admin@company.com',
      passwordHash: commonHash,
      role: Role.ADMIN,
    },
  });

  const devopsUser = await prisma.user.upsert({
    where: { email: 'devops@company.com' },
    update: { passwordHash: commonHash },
    create: {
      name: 'DevOps Member',
      email: 'devops@company.com',
      passwordHash: commonHash,
      role: Role.EMPLOYEE,
    },
  });

  const rndUser = await prisma.user.upsert({
    where: { email: 'rnd@company.com' },
    update: { passwordHash: commonHash },
    create: {
      name: 'R&D Member',
      email: 'rnd@company.com',
      passwordHash: commonHash,
      role: Role.EMPLOYEE,
    },
  });

  const qaUser = await prisma.user.upsert({
    where: { email: 'qa@company.com' },
    update: { passwordHash: commonHash },
    create: {
      name: 'QA Member',
      email: 'qa@company.com',
      passwordHash: commonHash,
      role: Role.EMPLOYEE,
    },
  });

  const employee = await prisma.user.upsert({
    where: { email: 'employee@company.com' },
    update: { passwordHash: commonHash },
    create: {
      name: 'Jainil Employee',
      email: 'employee@company.com',
      passwordHash: commonHash,
      role: Role.EMPLOYEE,
    },
  });

  // Workspaces
  const devopsWorkspace = await prisma.workspace.upsert({
    where: { slug: 'devops-cloud' },
    update: {},
    create: {
      name: 'DevOps & Cloud',
      slug: 'devops-cloud',
      description: 'Infrastructure, CI/CD, and cloud deployments',
      icon: 'server',
    },
  });

  const rndWorkspace = await prisma.workspace.upsert({
    where: { slug: 'research-development' },
    update: {},
    create: {
      name: 'Research & Development',
      slug: 'research-development',
      description: 'Prototypes, AI experiments, and R&D initiatives',
      icon: 'layers',
    },
  });

  const engWorkspace = await prisma.workspace.upsert({
    where: { slug: 'engineering' },
    update: {},
    create: {
      name: 'Engineering',
      slug: 'engineering',
      description: 'Core engineering and QA workflows',
      icon: 'code',
    },
  });

  // Remove any ad-hoc test duplicate projects under Engineering from earlier tests
  await prisma.project.deleteMany({
    where: {
      workspaceId: engWorkspace.id,
      name: 'devorbit',
    },
  });

  // Projects (1 per Claude Project URL)
  const devorbitProject = await prisma.project.upsert({
    where: { id: 'seed-proj-devorbit' },
    update: {
      workspaceId: devopsWorkspace.id,
      name: 'devorbit',
      claudeProjectUrl:
        'https://claude.ai/project/01a0af17-b929-753f-a837-7112e5e1bac1',
    },
    create: {
      id: 'seed-proj-devorbit',
      workspaceId: devopsWorkspace.id,
      name: 'devorbit',
      description: 'DevOps project linked directly to Claude Project',
      color: '#16A34A',
      claudeProjectUrl:
        'https://claude.ai/project/01a0af17-b929-753f-a837-7112e5e1bac1',
    },
  });

  const rndProject = await prisma.project.upsert({
    where: { id: 'seed-proj-rnd' },
    update: {
      workspaceId: rndWorkspace.id,
      name: 'R&D project',
      claudeProjectUrl:
        'https://claude.ai/project/01a08f11-0101-70f6-b201-42c9d6aaa0fc',
    },
    create: {
      id: 'seed-proj-rnd',
      workspaceId: rndWorkspace.id,
      name: 'R&D project',
      description: 'R&D experiments and architecture',
      color: '#D97757',
      claudeProjectUrl:
        'https://claude.ai/project/01a08f11-0101-70f6-b201-42c9d6aaa0fc',
    },
  });

  const qaProject = await prisma.project.upsert({
    where: { id: 'seed-proj-qa' },
    update: {
      workspaceId: engWorkspace.id,
      name: 'QA & Automation',
      claudeProjectUrl:
        'https://claude.ai/project/01a25030-2b14-7104-ad03-3d2045c3bfc8',
    },
    create: {
      id: 'seed-proj-qa',
      workspaceId: engWorkspace.id,
      name: 'QA & Automation',
      description: 'Engineering QA and test automation',
      color: '#2F6FED',
      claudeProjectUrl:
        'https://claude.ai/project/01a25030-2b14-7104-ad03-3d2045c3bfc8',
    },
  });

  // Strict 1-to-1 assignments per employee account
  const assignmentPairs: Array<{ userId: string; projectId: string }> = [
    { userId: devopsUser.id, projectId: devorbitProject.id },
    { userId: employee.id, projectId: devorbitProject.id },
    { userId: rndUser.id, projectId: rndProject.id },
    { userId: qaUser.id, projectId: qaProject.id },
  ];

  for (const pair of assignmentPairs) {
    await prisma.projectAssignment.deleteMany({
      where: {
        userId: pair.userId,
        projectId: { not: pair.projectId },
      },
    });

    await prisma.projectAssignment.upsert({
      where: {
        projectId_userId: {
          projectId: pair.projectId,
          userId: pair.userId,
        },
      },
      update: {},
      create: {
        projectId: pair.projectId,
        userId: pair.userId,
        assignedById: admin.id,
      },
    });
  }

  console.log('Seeded accounts:', {
    admin: admin.email,
    devops: devopsUser.email,
    rnd: rndUser.email,
    qa: qaUser.email,
    employee: employee.email,
  });
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
