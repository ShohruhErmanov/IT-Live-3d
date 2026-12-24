import { Injectable } from '@nestjs/common';
import { Database } from '../database/database.service';
import type { Prisma } from '../generated/prisma/client';

/** Who changed what. Metadata must not contain contact data or document texts. */
@Injectable()
export class AuditService {
  constructor(private readonly db: Database) {}

  async record(
    actorId: string,
    action: string,
    entityType: string,
    entityId: string | null,
    metadata?: Prisma.InputJsonObject,
  ): Promise<void> {
    await this.db.auditLog.create({
      data: { actorId, action, entityType, entityId, ...(metadata && { metadata }) },
    });
  }
}
