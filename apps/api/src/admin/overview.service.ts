import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  AdminConversationSummary,
  AdminMessage,
  AdminOverview,
  AdminQuestion,
  KnowledgeSourceRef,
  ProviderStatus,
  UsageDay,
} from '@itla/shared-types';
import { startOfDay, UsageService } from '../ai/usage.service';
import { Database, daysFromNow } from '../database/database.service';
import { ProviderKind } from '../generated/prisma/enums';
import { NotificationsService } from '../notifications/notifications.service';
import { SettingsService } from '../receptionist/settings.service';
import { ErrorLogService } from './error-log.service';

/** Read-only views for staff. */
@Injectable()
export class OverviewService {
  constructor(
    private readonly db: Database,
    private readonly settings: SettingsService,
    private readonly usage: UsageService,
    private readonly notifications: NotificationsService,
    private readonly errors: ErrorLogService,
  ) {}

  async overview(): Promise<AdminOverview> {
    const { db } = this;
    const today = { gte: startOfDay() };
    const settings = await this.settings.get();
    const [
      mode,
      published,
      courses,
      approved,
      documents,
      notIndexed,
      newLeads,
      openQuestions,
      conversations,
      turns,
      errors,
      notifications,
      lastCalls,
    ] = await Promise.all([
      this.settings.mode(settings),
      db.course.count({ where: { status: 'PUBLISHED' } }),
      db.course.count(),
      db.knowledgeDocument.count({ where: { status: 'APPROVED' } }),
      db.knowledgeDocument.count(),
      db.knowledgeDocument.count({ where: { indexStatus: { not: 'INDEXED' }, status: { not: 'RETIRED' } } }),
      db.lead.count({ where: { status: 'NEW' } }),
      db.unansweredQuestion.count({ where: { resolvedAt: null } }),
      db.conversation.count({ where: { startedAt: today } }),
      this.usage.aiTurnsToday(),
      this.errors.list(),
      this.notifications.status(),
      db.providerUsage.findMany({
        // "blocked" is about the content of an answer, not about the connection.
        where: { outcome: { not: 'blocked' } },
        orderBy: { createdAt: 'desc' },
        distinct: ['kind', 'provider'],
      }),
    ]);
    const lastCall = ({ kind, id }: ProviderStatus) => {
      const name = kind.replaceAll('-', '_').toUpperCase() as ProviderKind;
      const call = lastCalls.find((c) => c.kind === name && c.provider === id);
      return call ? { at: call.createdAt.toISOString(), outcome: call.outcome } : null;
    };
    return {
      mode,
      providers: this.settings.providers(settings).map((p) => ({ ...p, lastCall: lastCall(p) })),
      notifications,
      courses: { published, total: courses },
      knowledge: { approved, total: documents, notIndexed },
      newLeads,
      openQuestions,
      conversationsToday: conversations,
      aiTurnsToday: turns,
      errorsToday: errors.filter((e) => new Date(e.at) >= today.gte).length,
    };
  }

  async usageDays(days: number): Promise<UsageDay[]> {
    return this.db.$queryRaw<UsageDay[]>`
      SELECT to_char("createdAt", 'YYYY-MM-DD') AS day, kind::text AS kind, provider,
             count(*) FILTER (WHERE outcome <> 'blocked')::int AS calls,
             count(*) FILTER (WHERE outcome <> 'ok')::int AS failures,
             sum("inputTokens")::int AS "inputTokens", sum("outputTokens")::int AS "outputTokens",
             coalesce(avg("latencyMs") FILTER (WHERE outcome = 'ok'), 0)::int AS "averageMs"
        FROM provider_usage
       WHERE "createdAt" > ${daysFromNow(-days)}
       GROUP BY 1, 2, 3 ORDER BY 1 DESC, 2, 3`;
  }

  async conversations(take: number, cursor?: string): Promise<AdminConversationSummary[]> {
    const rows = await this.db.conversation.findMany({
      // Opening the panel alone is not a conversation.
      where: { messages: { some: { role: 'VISITOR' } } },
      orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
      take,
      ...(cursor && { cursor: { id: cursor }, skip: 1 }),
      include: { _count: { select: { messages: true, questions: true } } },
    });
    return rows.map((c) => ({
      id: c.id,
      locale: c.locale,
      status: c.status,
      startedAt: c.startedAt.toISOString(),
      messageCount: c._count.messages,
      unknownCount: c._count.questions,
    }));
  }

  async messages(conversationId: string): Promise<AdminMessage[]> {
    const rows = await this.db.message.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'asc' },
      take: 500,
    });
    if (rows.length === 0) throw new NotFoundException('Conversation not found');
    return rows.map((m) => ({
      id: m.id,
      role: m.role,
      text: m.text,
      grounding: m.grounding,
      sources: ((m.sources ?? []) as unknown as KnowledgeSourceRef[]).map(
        (s) => `${s.title} (v${s.version})`,
      ),
      provider: m.provider,
      createdAt: m.createdAt.toISOString(),
    }));
  }

  async questions(take: number, cursor?: string): Promise<AdminQuestion[]> {
    const rows = await this.db.unansweredQuestion.findMany({
      orderBy: [{ resolvedAt: { sort: 'desc', nulls: 'first' } }, { createdAt: 'desc' }, { id: 'desc' }],
      take,
      ...(cursor && { cursor: { id: cursor }, skip: 1 }),
    });
    return rows.map((q) => ({
      id: q.id,
      locale: q.locale,
      text: q.text,
      resolved: q.resolvedAt !== null,
      createdAt: q.createdAt.toISOString(),
    }));
  }

  async resolveQuestion(id: string, resolved: boolean): Promise<void> {
    const { count } = await this.db.unansweredQuestion.updateMany({
      where: { id },
      data: { resolvedAt: resolved ? new Date() : null },
    });
    if (count === 0) throw new NotFoundException('Question not found');
  }
}
