import { z } from 'zod';
import {
  CharacterAnimationIdSchema,
  EntityIdSchema,
  FacialExpressionIdSchema,
  RoomIdSchema,
  SceneIdSchema,
  SceneObjectIdSchema,
} from './ids.js';
import { LocaleSchema } from './locale.js';

/**
 * Assistant action contract (docs/AI_CHARACTER_INTEGRATION.md).
 *
 * The language model never touches the application directly. It proposes a list of actions; the API validates them
 * against this schema, authorizes them (e.g. referenced course exists and is published) and only then streams them to
 * the client, which validates them again before dispatching. Anything not expressible here cannot happen.
 */

/** Hard limits that keep AI output bounded (protects UI, TTS cost and against runaway generations). */
export const ASSISTANT_LIMITS = {
  maxSpeechChars: 1200,
  maxActionsPerTurn: 8,
  maxComparedCourses: 3,
  maxSuggestions: 4,
  maxSuggestionChars: 80,
} as const;

const SpeakAction = z.object({
  type: z.literal('SPEAK'),
  text: z.string().trim().min(1).max(ASSISTANT_LIMITS.maxSpeechChars),
  locale: LocaleSchema,
});

const PlayAnimationAction = z.object({
  type: z.literal('PLAY_ANIMATION'),
  animation: CharacterAnimationIdSchema,
  /** Loop only makes sense for state-like clips (idle, talking, listening, thinking, walking). */
  loop: z.boolean().default(false),
});

const SetExpressionAction = z.object({
  type: z.literal('SET_EXPRESSION'),
  expression: FacialExpressionIdSchema,
});

const NavigateToRoomAction = z.object({
  type: z.literal('NAVIGATE_TO_ROOM'),
  roomId: RoomIdSchema,
});

/** Shows what is known about a room without moving the visitor. */
const ShowRoomInfoAction = z.object({
  type: z.literal('SHOW_ROOM_INFO'),
  roomId: RoomIdSchema,
});

const StartTourAction = z.object({ type: z.literal('START_TOUR') });
const EndTourAction = z.object({ type: z.literal('END_TOUR') });
const ReturnToReceptionAction = z.object({ type: z.literal('RETURN_TO_RECEPTION') });

/** Turns to a real object of the academy and opens its card. */
const FocusObjectAction = z.object({
  type: z.literal('FOCUS_OBJECT'),
  sceneId: SceneIdSchema,
  objectId: SceneObjectIdSchema,
});

const ShowCourseAction = z.object({
  type: z.literal('SHOW_COURSE'),
  courseId: EntityIdSchema,
});

const CompareCoursesAction = z.object({
  type: z.literal('COMPARE_COURSES'),
  courseIds: z.array(EntityIdSchema).min(2).max(ASSISTANT_LIMITS.maxComparedCourses),
});

const PlayLessonVideoAction = z.object({
  type: z.literal('PLAY_LESSON_VIDEO'),
  lessonId: EntityIdSchema,
});

const ShowProjectAction = z.object({
  type: z.literal('SHOW_PROJECT'),
  projectId: EntityIdSchema,
});

const ShowBookingAction = z.object({
  type: z.literal('SHOW_BOOKING'),
  /** Pre-selects a course in the trial-lesson form; the visitor can still change it. */
  courseId: EntityIdSchema.optional(),
});

export const HANDOFF_REASONS = [
  'visitor_requested_human',
  'information_unavailable',
  'pricing_or_contract_question',
  'complaint_or_sensitive_topic',
  'booking_assistance',
] as const;

const RequestAdminHandoffAction = z.object({
  type: z.literal('REQUEST_ADMIN_HANDOFF'),
  reason: z.enum(HANDOFF_REASONS),
});

const EndConversationAction = z.object({
  type: z.literal('END_CONVERSATION'),
});

export const AssistantActionSchema = z.discriminatedUnion('type', [
  SpeakAction,
  PlayAnimationAction,
  SetExpressionAction,
  NavigateToRoomAction,
  ShowRoomInfoAction,
  StartTourAction,
  EndTourAction,
  ReturnToReceptionAction,
  FocusObjectAction,
  ShowCourseAction,
  CompareCoursesAction,
  PlayLessonVideoAction,
  ShowProjectAction,
  ShowBookingAction,
  RequestAdminHandoffAction,
  EndConversationAction,
]);
export type AssistantAction = z.infer<typeof AssistantActionSchema>;
export type AssistantActionType = AssistantAction['type'];

/**
 * Actions that move the visitor through the building. The client never runs them on its own: it offers them as a
 * button, and the visitor's click is the consent to be moved.
 */
export const GUIDED_MOVEMENT_ACTIONS = [
  'START_TOUR',
  'NAVIGATE_TO_ROOM',
  'RETURN_TO_RECEPTION',
  'FOCUS_OBJECT',
] as const satisfies readonly AssistantActionType[];

export function needsMovementConsent(action: AssistantAction): boolean {
  return (GUIDED_MOVEMENT_ACTIONS as readonly string[]).includes(action.type);
}

/**
 * How well the answer is supported by approved academy knowledge.
 * - `grounded`: every fact comes from the cited sources
 * - `partial`: some of the question is answered by sources, the rest is named as unconfirmed
 * - `unknown`: nothing approved answers it; accompanied by an honest fallback and a way to reach an administrator
 * - `conversational`: greeting, question to the visitor or directions in the building; states no academy facts
 */
export const GroundingSchema = z.enum(['grounded', 'partial', 'unknown', 'conversational']);
export type Grounding = z.infer<typeof GroundingSchema>;

export const KnowledgeSourceRefSchema = z.object({
  kind: z.enum(['document', 'course']).default('document'),
  /** Id of the knowledge document or of the course. */
  documentId: EntityIdSchema,
  /** Version of the approved content the answer was based on (audit trail). */
  version: z.number().int().positive(),
  title: z.string().max(200).default(''),
});
export type KnowledgeSourceRef = z.infer<typeof KnowledgeSourceRefSchema>;

/** `ai`: written by a language model from approved content. `guided`: fixed rules and literal approved text. */
export const AssistantModeSchema = z.enum(['ai', 'guided']);
export type AssistantMode = z.infer<typeof AssistantModeSchema>;

/** One assistant turn as delivered to the client. */
export const AssistantTurnSchema = z
  .object({
    conversationId: EntityIdSchema,
    turnId: EntityIdSchema,
    mode: AssistantModeSchema.default('guided'),
    grounding: GroundingSchema,
    sources: z.array(KnowledgeSourceRefSchema).max(10),
    actions: z.array(AssistantActionSchema).min(1).max(ASSISTANT_LIMITS.maxActionsPerTurn),
    /** Short replies the visitor can choose instead of typing. */
    suggestions: z
      .array(z.string().trim().min(1).max(ASSISTANT_LIMITS.maxSuggestionChars))
      .max(ASSISTANT_LIMITS.maxSuggestions)
      .default([]),
  })
  .superRefine((turn, ctx) => {
    if (turn.grounding === 'grounded' && turn.sources.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['sources'],
        message: 'A grounded answer must cite at least one approved knowledge source.',
      });
    }
    if (!turn.actions.some((a) => a.type === 'SPEAK')) {
      ctx.addIssue({
        code: 'custom',
        path: ['actions'],
        message: 'Every turn must contain at least one SPEAK action so the visitor gets a textual answer.',
      });
    }
  });
export type AssistantTurn = z.infer<typeof AssistantTurnSchema>;

/** Parse untrusted input (e.g. LLM output or a socket frame). Never throws. */
export function parseAssistantTurn(input: unknown) {
  return AssistantTurnSchema.safeParse(input);
}
