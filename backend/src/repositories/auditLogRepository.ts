import type { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';

export interface AuditLogInput {
  actorId: string;
  action: string;
  targetType: string;
  targetId: string;
  metadata?: Record<string, unknown>;
}

export interface AuditLogRepository {
  record(input: AuditLogInput): Promise<void>;
}

export const prismaAuditLogRepository: AuditLogRepository = {
  async record(input) {
    console.log(
      `[AuditLog] ${input.action} actor=${input.actorId} target=${input.targetType}:${input.targetId}`,
      input.metadata ?? {},
    );
    await prisma.auditLog.create({
      data: {
        actorId: input.actorId,
        action: input.action,
        targetType: input.targetType,
        targetId: input.targetId,
        ...(input.metadata
          ? { metadata: input.metadata as Prisma.InputJsonValue }
          : {}),
      },
    });
  },
};
