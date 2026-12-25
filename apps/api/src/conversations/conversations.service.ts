import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  AssistantTurnSchema,
  VisitorNeedsSchema,
  type AssistantMode,
  type AssistantTurn,
  type CharacterAnimationId,
  type ConversationEvent,
  type ConversationStarted,
  type Grounding,
  type Locale,
  type SendMessageRequest,
  type VisitorNeeds,
} from '@itla/shared-types';
import { GUIDED_TOUR } from '@itla/scene-config';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { AI_ADAPTERS, ProviderError, type AiAdapters } from '../ai/ai.types';
import { ENV, type ApiEnv } from '../config/env';
import { CoursesService, toPublicCourse } from '../courses/courses.service';
import { Database, daysFromNow } from '../database/database.service';
import type { Conversation } from '../generated/prisma/client';
import { KnowledgeService } from '../knowledge/knowledge.service';
import { SettingsService } from '../receptionist/settings.service';
import { AiResponder } from './ai-responder';
import type { Draft, TurnInput } from './draft';
import { respondGuided } from './guided-responder';
import { PHRASES, SUGGESTIONS } from './phrases';
import { detectLocale, redactContacts } from './text';

/** Messages the model sees again. Older ones matter little here and would only cost. */
const HISTORY = 12;

const ContextSchema = z.object({
  needs: VisitorNeedsSchema.default({}),
  asked: VisitorNeedsSchema.keyof().optional(),
});

@Injectable()
export class ConversationsService {
  private readonly logger = new Logger(ConversationsService.name);
  /** Conversations with an answer in progress: one at a time keeps the history in order. */
  private readonly busy = new Set<string>();

  constructor(
    private readonly db: Database,
    private readonly courses: CoursesService,
    private readonly knowledge: KnowledgeService,
    private readonly settings: SettingsService,
    private readonly aiResponder: AiResponder,
    @Inject(AI_ADAPTERS) private readonly ai: AiAdapters,
    @Inject(ENV) private readonly env: ApiEnv,
  ) {}

  async start(visitorId: string, requested: Locale): Promise<ConversationStarted> {
    const settings = await this.settings.get();
    if (!settings.enabled) throw new ForbiddenException('The receptionist is switched off');
    const locale = settings.locales.includes(requested) ? requested : settings.locales[0]!;
    const conversation = await this.db.conversation.create({
      data: { visitorId, locale, expiresAt: daysFromNow(this.env.RETENTION_CONVERSATION_DAYS) },
    });
    const suggest = SUGGESTIONS[locale];
    const draft: Draft = {
      answer: PHRASES[locale].greeting,
      grounding: 'conversational',
      sources: [],
      actions: [],
      suggestions: [suggest.about, suggest.child, suggest.trial, suggest.tour],
      needs: {},
      gesture: 'greeting',
    };
    // The greeting is a fixed text, but the visitor should see from the start which mode answers.
    const greeting = composeTurn(conversation.id, draft, locale, await this.settings.mode(settings));
    await this.saveAnswer(greeting, draft, null, 0);
    return { conversationId: conversation.id, greeting };
  }

  async setLocale(id: string, visitorId: string, locale: Locale): Promise<void> {
    await this.find(id, visitorId);
    if (!(await this.settings.get()).locales.includes(locale)) {
      throw new BadRequestException('This language is switched off');
    }
    await this.db.conversation.update({ where: { id }, data: { locale, localeLocked: true } });
  }

  /** The conversation if it belongs to the visitor and is still open. */
  async find(id: string, visitorId: string): Promise<Conversation> {
    const conversation = await this.db.conversation.findFirst({
      where: { id, visitorId, expiresAt: { gt: new Date() } },
    });
    if (!conversation) throw new NotFoundException('Conversation not found');
    if (conversation.status === 'CLOSED') throw new ConflictException('The conversation is closed');
    return conversation;
  }

  /**
   * What the receptionist says at a stop of the tour: a reviewed text, never a generated one. It becomes part of the
   * conversation, so it can be read aloud and the visitor can ask about it.
   */
  async explainTourStop(id: string, visitorId: string, stopId: string): Promise<AssistantTurn> {
    const conversation = await this.find(id, visitorId);
    const stop = GUIDED_TOUR.find((candidate) => candidate.id === stopId);
    if (!stop) throw new NotFoundException('Unknown tour stop');
    const settings = await this.settings.get();
    if (!settings.enabled) throw new ForbiddenException('The receptionist is switched off');
    if (this.busy.has(id)) throw new ConflictException('The previous message is still being answered');
    const locale = conversation.locale as Locale;
    const { needs, asked } = ContextSchema.catch({ needs: {} }).parse(conversation.context ?? {});
    const draft: Draft = {
      answer: stop.text[locale],
      grounding: 'conversational',
      sources: [],
      actions: [],
      suggestions: [],
      needs,
      ...(asked && { asked }),
      gesture: 'pointing',
    };
    const turn = composeTurn(id, draft, locale, await this.settings.mode(settings));
    await this.saveAnswer(turn, draft, null, 0);
    return turn;
  }

  async answer(
    id: string,
    visitorId: string,
    message: SendMessageRequest,
    onStatus: (event: ConversationEvent) => void = () => {},
    signal?: AbortSignal,
  ): Promise<AssistantTurn> {
    const conversation = await this.find(id, visitorId);
    const settings = await this.settings.get();
    if (!settings.enabled) throw new ForbiddenException('The receptionist is switched off');
    if (this.busy.has(id)) throw new ConflictException('The previous message is still being answered');
    this.busy.add(id);
    const start = performance.now();
    try {
      const text = redactContacts(message.text);
      const locale = await this.chooseLocale(conversation, text, settings.locales);
      const history = await this.history(id);
      await this.db.message.create({ data: { conversationId: id, role: 'VISITOR', text } });

      onStatus({ type: 'status', status: 'searching' });
      const [courses, knowledge] = await Promise.all([
        this.courses.published(),
        this.knowledge.search(text, locale),
      ]);
      const { needs, asked } = ContextSchema.catch({ needs: {} }).parse(conversation.context ?? {});
      const input: TurnInput = {
        text,
        locale,
        history,
        needs,
        courses: courses.map((course) => ({
          course: toPublicCourse(course, locale),
          revision: course.revision,
        })),
        knowledge,
        ...(asked && { asked }),
        ...(message.roomId && { roomId: message.roomId }),
      };

      let mode = await this.settings.mode(settings);
      let draft: Draft | null = null;
      if (mode === 'ai') {
        onStatus({ type: 'status', status: 'thinking' });
        draft = await this.askModel(input, settings.extraInstructions, signal);
        if (!draft) mode = 'guided';
      }
      draft ??= respondGuided(input);

      const turn = composeTurn(id, draft, locale, mode);
      await this.saveAnswer(turn, draft, mode === 'ai' ? this.ai.llm!.id : null, performance.now() - start);
      if (draft.grounding === 'unknown' || draft.grounding === 'partial') {
        await this.db.unansweredQuestion.create({
          data: { conversationId: id, locale, text, expiresAt: conversation.expiresAt },
        });
      }
      return turn;
    } finally {
      this.busy.delete(id);
    }
  }

  /** null = no usable model answer: the visitor gets the guided one instead of an error. */
  private async askModel(input: TurnInput, notes: string, signal?: AbortSignal): Promise<Draft | null> {
    try {
      return await this.aiResponder.respond(input, notes, signal);
    } catch (error) {
      if (error instanceof ProviderError) return null;
      throw error;
    }
  }

  private async chooseLocale(conversation: Conversation, text: string, enabled: Locale[]): Promise<Locale> {
    const current = conversation.locale as Locale;
    if (conversation.localeLocked) return current;
    const detected = detectLocale(text);
    if (!detected || detected === current || !enabled.includes(detected)) return current;
    await this.db.conversation.update({ where: { id: conversation.id }, data: { locale: detected } });
    return detected;
  }

  /** Starts with a visitor message, as model providers require. */
  private async history(id: string): Promise<TurnInput['history']> {
    const messages = await this.db.message.findMany({
      where: { conversationId: id, role: { in: ['VISITOR', 'ASSISTANT'] } },
      orderBy: { createdAt: 'desc' },
      take: HISTORY,
    });
    const history = messages.reverse().map((m) => ({
      role: m.role === 'VISITOR' ? ('visitor' as const) : ('assistant' as const),
      text: m.text,
    }));
    const first = history.findIndex((m) => m.role === 'visitor');
    return first < 0 ? [] : history.slice(first);
  }

  private async saveAnswer(
    turn: AssistantTurn,
    draft: Draft,
    provider: string | null,
    ms: number,
  ): Promise<void> {
    const context: { needs: VisitorNeeds; asked?: string } = {
      needs: draft.needs,
      ...(draft.asked && { asked: draft.asked }),
    };
    await this.db.$transaction([
      this.db.message.create({
        data: {
          id: turn.turnId,
          conversationId: turn.conversationId,
          role: 'ASSISTANT',
          text: draft.answer,
          actions: turn.actions,
          grounding: turn.grounding,
          sources: turn.sources,
          provider,
          latencyMs: Math.round(ms),
        },
      }),
      this.db.conversation.update({
        where: { id: turn.conversationId },
        data: { context: context },
      }),
    ]);
    this.logger.debug(`turn ${turn.turnId}: ${turn.mode}, ${turn.grounding}, ${Math.round(ms)} ms`);
  }
}

const GESTURE: Record<Grounding, CharacterAnimationId> = {
  grounded: 'explaining',
  partial: 'explaining',
  unknown: 'talking',
  conversational: 'talking',
};

/** Builds the turn and checks it against the public contract once more. A mistake here is a bug, not a visitor error. */
export function composeTurn(
  conversationId: string,
  draft: Draft,
  locale: Locale,
  mode: AssistantMode,
): AssistantTurn {
  const moves = draft.actions.some((a) => a.type === 'NAVIGATE_TO_ROOM' || a.type === 'START_TOUR');
  return AssistantTurnSchema.parse({
    conversationId,
    turnId: randomUUID(),
    mode,
    grounding: draft.grounding,
    sources: draft.sources,
    actions: [
      { type: 'SPEAK', text: draft.answer, locale },
      {
        type: 'PLAY_ANIMATION',
        animation: draft.gesture ?? (moves ? 'pointing' : GESTURE[draft.grounding]),
      },
      ...draft.actions,
    ],
    suggestions: [...new Set(draft.suggestions)].slice(0, 4),
  });
}
