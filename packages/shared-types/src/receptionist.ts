import { z } from 'zod';
import { AssistantModeSchema, AssistantTurnSchema } from './assistant-actions.js';
import { ApiErrorResponseSchema } from './api.js';
import { EntityIdSchema, RoomIdSchema } from './ids.js';
import { LocaleSchema } from './locale.js';

/** Public API of the AI receptionist (docs/PHASE_04_API_CONTRACTS.md). */

export const RECEPTIONIST_LIMITS = {
  maxMessageChars: 1000,
  maxNoteChars: 500,
  maxRecordingSeconds: 30,
  /** 30 s of 16 kHz mono PCM16 plus the WAV header, rounded up. */
  maxAudioBytes: 1_000_000,
} as const;

// ---- What the visitor is looking for ---------------------------------------------------------------------------------

export const VisitorKindSchema = z.enum(['parent', 'student', 'other']);
export type VisitorKind = z.infer<typeof VisitorKindSchema>;

/** Ages are only ever collected as a band; a date of birth or a child's name is never asked for. */
export const AGE_BANDS = ['under-7', '7-9', '10-12', '13-15', '16-17', '18-plus'] as const;
export const AgeBandSchema = z.enum(AGE_BANDS);
export type AgeBand = z.infer<typeof AgeBandSchema>;
export const AGE_BAND_RANGE: Record<AgeBand, readonly [min: number, max: number]> = {
  'under-7': [0, 6],
  '7-9': [7, 9],
  '10-12': [10, 12],
  '13-15': [13, 15],
  '16-17': [16, 17],
  '18-plus': [18, 99],
};

/** What a visitor may be interested in. Staff put the same tags on courses; the model never maps them itself. */
export const INTEREST_TAGS = [
  'programming',
  'websites',
  'games',
  'mobile',
  'design',
  'security',
  'data-ai',
  'robotics',
] as const;
export const InterestTagSchema = z.enum(INTEREST_TAGS);
export type InterestTag = z.infer<typeof InterestTagSchema>;

export const ExperienceSchema = z.enum(['none', 'some', 'confident']);
export type Experience = z.infer<typeof ExperienceSchema>;

export const SchedulePreferenceSchema = z.enum(['weekdays', 'weekends', 'any']);

/** Structured, non-identifying needs assessment. Kept with the conversation and deleted with it. */
export const VisitorNeedsSchema = z.object({
  visitorType: VisitorKindSchema.optional(),
  ageBand: AgeBandSchema.optional(),
  interests: z.array(InterestTagSchema).max(INTEREST_TAGS.length).optional(),
  experience: ExperienceSchema.optional(),
  schedulePreference: SchedulePreferenceSchema.optional(),
});
export type VisitorNeeds = z.infer<typeof VisitorNeedsSchema>;

// ---- Configuration the browser may know ------------------------------------------------------------------------------

export const ReceptionistConfigSchema = z.object({
  enabled: z.boolean(),
  mode: AssistantModeSchema,
  locales: z.array(LocaleSchema).min(1),
  voice: z.object({ input: z.boolean(), output: z.boolean() }),
  /** The wording the visitor agrees to; the version is sent back with the request. */
  consent: z.object({ version: z.string(), text: z.record(LocaleSchema, z.string()) }),
});
export type ReceptionistConfig = z.infer<typeof ReceptionistConfigSchema>;

// ---- Conversation ----------------------------------------------------------------------------------------------------

export const StartConversationRequestSchema = z.strictObject({ locale: LocaleSchema });

export const ConversationStartedSchema = z.object({
  conversationId: EntityIdSchema,
  greeting: AssistantTurnSchema,
});
export type ConversationStarted = z.infer<typeof ConversationStartedSchema>;

export const SendMessageRequestSchema = z.strictObject({
  text: z.string().trim().min(1).max(RECEPTIONIST_LIMITS.maxMessageChars),
  /** Where the visitor is right now, so that "what is this room?" can be answered. */
  roomId: RoomIdSchema.optional(),
});
export type SendMessageRequest = z.infer<typeof SendMessageRequestSchema>;

/** The visitor has arrived at a stop of the guided tour and hears about it. The server knows the text. */
export const ExplainTourStopRequestSchema = z.strictObject({ stopId: z.string().min(1).max(64) });
export type ExplainTourStopRequest = z.infer<typeof ExplainTourStopRequestSchema>;

/** Choosing a language by hand keeps it for the rest of the conversation. */
export const UpdateConversationRequestSchema = z.strictObject({ locale: LocaleSchema });

/** Events of `POST /conversations/:id/messages` with `Accept: text/event-stream`. */
export const ConversationEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('status'), status: z.enum(['searching', 'thinking']) }),
  z.object({ type: z.literal('turn'), turn: AssistantTurnSchema }),
  z.object({ type: z.literal('error'), error: ApiErrorResponseSchema.shape.error }),
]);
export type ConversationEvent = z.infer<typeof ConversationEventSchema>;

export const TranscriptSchema = z.object({ text: z.string() });

// ---- Courses ---------------------------------------------------------------------------------------------------------

/** A published course in one language. Fields the academy has not confirmed are null, never guessed. */
export const PublicCourseSchema = z.object({
  id: EntityIdSchema,
  slug: z.string(),
  title: z.string(),
  summary: z.string(),
  description: z.string(),
  learningOutcomes: z.array(z.string()),
  prerequisites: z.string().nullable(),
  tags: z.array(z.string()),
  minAge: z.number().int().nullable(),
  maxAge: z.number().int().nullable(),
  durationWeeks: z.number().int().nullable(),
  lessonsPerWeek: z.number().int().nullable(),
  lessonMinutes: z.number().int().nullable(),
  /** In minor units; null = not published, an administrator has to be asked. */
  price: z.object({ amountMinor: z.number().int(), currency: z.string() }).nullable(),
  schedule: z.string().nullable(),
  trialLesson: z.string().nullable(),
  evaluation: z.string().nullable(),
  certificate: z.string().nullable(),
});
export type PublicCourse = z.infer<typeof PublicCourseSchema>;

// ---- Consultation request --------------------------------------------------------------------------------------------

/** International form; spaces, brackets and dashes are removed before the check. */
export const PhoneSchema = z
  .string()
  .transform((v) => v.replace(/[\s()-]/g, ''))
  .pipe(z.string().regex(/^\+[1-9]\d{7,14}$/, 'Phone number in international form expected, e.g. +998…'));

/**
 * A wish to be contacted or to try a lesson. It is never a confirmed booking: an administrator answers it.
 * Asks for nothing that identifies a child.
 */
export const ConsultationRequestSchema = z
  .strictObject({
    kind: z.enum(['trial-lesson', 'callback']),
    contactName: z.string().trim().min(1).max(100),
    phone: PhoneSchema.optional(),
    email: z.email().max(254).toLowerCase().optional(),
    preferredLocale: LocaleSchema,
    studentAgeBand: AgeBandSchema.optional(),
    courseId: EntityIdSchema.optional(),
    preferredTime: z.string().trim().max(100).optional(),
    note: z.string().trim().max(RECEPTIONIST_LIMITS.maxNoteChars).optional(),
    conversationId: EntityIdSchema.optional(),
    consent: z.strictObject({ accepted: z.literal(true), version: z.string().min(1).max(40) }),
  })
  .refine((v) => v.phone !== undefined || v.email !== undefined, {
    path: ['phone'],
    message: 'A phone number or an e-mail address is needed.',
  });
export type ConsultationRequest = z.input<typeof ConsultationRequestSchema>;

export const ConsultationReceivedSchema = z.object({
  requestId: EntityIdSchema,
  /** Always `received`: only staff can turn a request into an appointment. */
  status: z.literal('received'),
});
