import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AgeBandSchema,
  type AdminLead,
  type ConsultationRequestSchema,
  type LEAD_STATUSES,
  type LocalizedText,
} from '@itla/shared-types';
import type { z } from 'zod';
import { isUniqueViolation } from '../common/database-errors';
import { ENV, type ApiEnv } from '../config/env';
import { Database, daysFromNow } from '../database/database.service';
import type { Prisma } from '../generated/prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { CONSENT_VERSION, consentText } from '../receptionist/consent';

const WITH_COURSE = { bookings: { include: { course: { select: { title: true } } }, take: 1 } } as const;
type LeadRow = Prisma.LeadGetPayload<{ include: typeof WITH_COURSE }>;

/** Requests of visitors to be called or to try a lesson. Nothing here ever becomes a confirmed appointment by itself. */
@Injectable()
export class LeadsService {
  constructor(
    private readonly db: Database,
    private readonly notifications: NotificationsService,
    @Inject(ENV) private readonly env: ApiEnv,
  ) {}

  /** Returns only after the request is stored. The same key again returns the first request instead of a second one. */
  async create(
    visitorId: string,
    idempotencyKey: string,
    input: z.output<typeof ConsultationRequestSchema>,
  ): Promise<string> {
    const existing = await this.byKey(idempotencyKey, visitorId);
    if (existing) return existing;
    if (input.consent.version !== CONSENT_VERSION) {
      throw new ConflictException('The consent text has changed; please read and accept the current one');
    }
    if (input.courseId) {
      const course = await this.db.course.count({ where: { id: input.courseId, status: 'PUBLISHED' } });
      if (course === 0) throw new BadRequestException('Unknown course');
    }
    if (input.conversationId) {
      const own = await this.db.conversation.count({ where: { id: input.conversationId, visitorId } });
      if (own === 0) throw new BadRequestException('Unknown conversation');
    }
    const trial = input.kind === 'trial-lesson';
    try {
      const lead = await this.db.lead.create({
        data: {
          visitorId,
          conversationId: input.conversationId ?? null,
          source: trial ? 'BOOKING_FORM' : 'ASSISTANT_HANDOFF',
          contactName: input.contactName,
          phone: input.phone ?? null,
          email: input.email ?? null,
          preferredLocale: input.preferredLocale,
          preferredTime: input.preferredTime || null,
          note: input.note || null,
          consentText: consentText(this.env.RETENTION_LEAD_DAYS)[input.preferredLocale],
          consentVersion: CONSENT_VERSION,
          consentAt: new Date(),
          idempotencyKey,
          expiresAt: daysFromNow(this.env.RETENTION_LEAD_DAYS),
          ...(this.notifications.enabled && { notification: { create: {} } }),
          ...(trial && {
            bookings: {
              create: {
                visitorId,
                courseId: input.courseId ?? null,
                studentAgeBand: input.studentAgeBand ?? null,
              },
            },
          }),
        },
      });
      await this.db.auditLog.create({
        data: {
          action: 'lead.received',
          entityType: 'lead',
          entityId: lead.id,
          metadata: { consent: CONSENT_VERSION },
        },
      });
      // The visitor does not wait for the messenger.
      void this.notifications.deliverDue();
      return lead.id;
    } catch (error) {
      const winner = isUniqueViolation(error) ? await this.byKey(idempotencyKey, visitorId) : null;
      if (winner) return winner;
      throw error;
    }
  }

  private async byKey(idempotencyKey: string, visitorId: string): Promise<string | null> {
    const lead = await this.db.lead.findFirst({ where: { idempotencyKey, visitorId }, select: { id: true } });
    return lead?.id ?? null;
  }

  async list(take: number, cursor?: string): Promise<AdminLead[]> {
    const leads = await this.db.lead.findMany({
      include: WITH_COURSE,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take,
      ...(cursor && { cursor: { id: cursor }, skip: 1 }),
    });
    return leads.map(toAdmin);
  }

  async setStatus(id: string, status: (typeof LEAD_STATUSES)[number]): Promise<void> {
    const { count } = await this.db.lead.updateMany({ where: { id }, data: { status } });
    if (count === 0) throw new NotFoundException('Request not found');
  }

  /** For deletion requests of visitors; removes the contact data and the trial lesson wish for good. */
  async remove(id: string): Promise<void> {
    const { count } = await this.db.lead.deleteMany({ where: { id } });
    if (count === 0) throw new NotFoundException('Request not found');
  }
}

function toAdmin(lead: LeadRow): AdminLead {
  const booking = lead.bookings[0];
  return {
    id: lead.id,
    kind: lead.source === 'BOOKING_FORM' ? 'trial-lesson' : 'callback',
    status: lead.status,
    contactName: lead.contactName,
    phone: lead.phone,
    email: lead.email,
    preferredLocale: lead.preferredLocale,
    studentAgeBand: AgeBandSchema.nullable()
      .catch(null)
      .parse(booking?.studentAgeBand ?? null),
    courseTitle: (booking?.course?.title as LocalizedText | undefined)?.uz ?? null,
    preferredTime: lead.preferredTime,
    note: lead.note,
    consentVersion: lead.consentVersion,
    consentAt: lead.consentAt.toISOString(),
    expiresAt: lead.expiresAt.toISOString(),
    createdAt: lead.createdAt.toISOString(),
  };
}
