import type { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';

export interface AuditLogInput {
  actorId: string;
  action: string;
  targetType: string;
  targetId: string;
  metadata?: Record<string, unknown>;
}

/** Identity of the row that was just written, used to collapse duplicate alerts. */
export interface AuditLogEntry {
  id: string;
}

export interface AuditLogRepository {
  record(input: AuditLogInput): Promise<AuditLogEntry>;
  /**
   * Id of the oldest event with this actor+action inside the window. When it is
   * the row we just wrote, the alert is fresh; when it is an older row, the
   * request is a repeat and the alert is skipped.
   */
  findEarliestEventId(
    actorId: string,
    action: string,
    since: Date,
  ): Promise<string | null>;
}

export const prismaAuditLogRepository: AuditLogRepository = {
  async record(input) {
    console.log(
      `[AuditLog] ${input.action} actor=${input.actorId} target=${input.targetType}:${input.targetId}`,
      input.metadata ?? {},
    );
    const row = await prisma.auditLog.create({
      data: {
        actorId: input.actorId,
        action: input.action,
        targetType: input.targetType,
        targetId: input.targetId,
        ...(input.metadata
          ? { metadata: input.metadata as Prisma.InputJsonValue }
          : {}),
      },
      select: { id: true },
    });
    return row;
  },

  async findEarliestEventId(actorId, action, since) {
    const row = await prisma.auditLog.findFirst({
      where: { actorId, action, createdAt: { gte: since } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { id: true },
    });
    return row?.id ?? null;
  },
};
