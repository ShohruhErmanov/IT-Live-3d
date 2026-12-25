import { z } from 'zod';
import { EntityIdSchema } from './ids.js';
import { LocaleSchema, LocalizedTextSchema, type Locale } from './locale.js';

/** Staff API of the receptionist (docs/PHASE_04_API_CONTRACTS.md §3). */

export const STAFF_ROLES = ['OWNER', 'ADMIN', 'CONTENT_MANAGER', 'SALES_MANAGER', 'VIEWER'] as const;
export const StaffRoleSchema = z.enum(STAFF_ROLES);
export type StaffRole = z.infer<typeof StaffRoleSchema>;

/** Who may do what (docs/ADMIN_ARCHITECTURE.md §4). The API enforces it; the admin app only hides what is not allowed. */
export const PERMISSIONS = {
  viewOverview: ['OWNER', 'ADMIN', 'CONTENT_MANAGER', 'SALES_MANAGER', 'VIEWER'],
  editContent: ['OWNER', 'ADMIN', 'CONTENT_MANAGER'],
  publishContent: ['OWNER', 'ADMIN'],
  viewConversations: ['OWNER', 'ADMIN', 'SALES_MANAGER'],
  manageLeads: ['OWNER', 'ADMIN', 'SALES_MANAGER'],
  deleteLeads: ['OWNER', 'ADMIN'],
  manageSettings: ['OWNER', 'ADMIN'],
} as const satisfies Record<string, readonly StaffRole[]>;
export type Permission = keyof typeof PERMISSIONS;

export function hasPermission(role: StaffRole, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly StaffRole[]).includes(role);
}

export const LoginRequestSchema = z.strictObject({
  email: z.email().max(254).toLowerCase(),
  password: z.string().min(1).max(200),
});

export const StaffProfileSchema = z.object({
  id: EntityIdSchema,
  displayName: z.string(),
  role: StaffRoleSchema,
});
export type StaffProfile = z.infer<typeof StaffProfileSchema>;

// ---- Settings --------------------------------------------------------------------------------------------------------

/** Speech models of ElevenLabs that list Uzbek; empty = the one named in the environment. */
export const SPEECH_MODELS = ['', 'eleven_v4', 'eleven_v4_turbo', 'eleven_v3'] as const;

/** What happens with the voice at a stop of the tour. */
export const TOUR_SPEECH = [
  /** Speaks, then goes on to the next room by itself. */
  'auto',
  /** Speaks, then waits for the visitor. */
  'wait',
  /** Only the text. */
  'text',
] as const;

/** Steadiness of the voice. ElevenLabs v3 accepts only these three values. */
export const VOICE_STABILITY = [0, 0.5, 1] as const;

const GreetingText = z.string().trim().min(1).max(600);

export const ReceptionistSettingsSchema = z
  .strictObject({
    enabled: z.boolean(),
    /** Off = guided mode even if a provider is configured. */
    aiEnabled: z.boolean(),
    voiceEnabled: z.boolean(),
    locales: z.array(LocaleSchema).min(1).max(3),
    /** Language in which the site greets somebody who has not chosen one. */
    defaultLocale: LocaleSchema,
    /** Voice of the provider for all languages; empty = the voices named in the environment. An id, never a key. */
    voiceId: z.string().regex(/^[A-Za-z0-9:-]{0,100}$/),
    voiceSpeed: z.number().min(0.7).max(1.2),
    voiceStability: z.union(VOICE_STABILITY.map((v) => z.literal(v))),
    voiceModel: z.enum(SPEECH_MODELS),
    /** How closely the voice keeps to its original, and how much it exaggerates its manner. Not every model uses them. */
    voiceSimilarity: z.number().min(0).max(1),
    voiceStyle: z.number().min(0).max(1),
    /** One per line, "written = spoken". For Uzbek only: it helps with names a voice reads wrongly. */
    pronunciations: z
      .string()
      .trim()
      .max(4000)
      .refine((v) => v === '' || v.split('\n').every((line) => /^\s*[^=]+=[^=]+$/.test(line)), {
        message: 'One word per line: written = spoken.',
      }),
    /** The spoken words are also shown while the voice can be heard. Without a voice they are always shown. */
    subtitles: z.boolean(),
    tourSpeech: z.enum(TOUR_SPEECH),
    /** First words of a conversation; null = the standard text. */
    greeting: z.strictObject({ uz: GreetingText, ru: GreetingText, en: GreetingText }).nullable(),
    /** How long finished speech of approved texts is kept; 0 = not at all. Answers to visitors are never kept. */
    speechCacheDays: z.number().int().min(0).max(365),
    /** Notes on tone and emphasis. They are added below the fixed rules and cannot change them. */
    extraInstructions: z.string().trim().max(4000),
    /** Model turns per day for all visitors together; protects against cost abuse. */
    dailyAiTurns: z.number().int().min(0).max(100_000),
  })
  .refine((s) => s.locales.includes(s.defaultLocale), {
    path: ['defaultLocale'],
    message: 'The default language is switched off.',
  });
export type ReceptionistSettings = z.infer<typeof ReceptionistSettingsSchema>;

export const PROVIDER_KINDS = ['llm', 'embedding', 'speech-to-text', 'text-to-speech'] as const;

/** Which adapters the server runs. Names only: a key is never part of any response. */
export interface ProviderStatus {
  kind: (typeof PROVIDER_KINDS)[number];
  /** Provider named in the environment, or null for "none". */
  selected: string | null;
  /** Environment variables the chosen provider still needs. While there are any, it is switched off. */
  missing: string[];
  /** Adapter and model that really run. */
  id: string | null;
  configured: boolean;
}

/** Result of one small real call. It costs what such a call costs. */
export type ProviderCheck = { ok: true; ms: number } | { ok: false; reason: string };
export const ProviderKindSchema = z.enum(PROVIDER_KINDS);

/** Messages to the staff about new requests. */
export interface NotificationStatus {
  configured: boolean;
  /** Environment variables that are still needed. */
  missing: string[];
  pending: number;
  /** Given up after several attempts, or refused because of wrong settings. */
  failed: number;
  /** When the messenger last confirmed a message. */
  lastDeliveredAt: string | null;
}

/** `ok` only if the messenger has confirmed the test message. */
export type NotificationCheck = { ok: true } | { ok: false; reason: string };

export interface AdminError {
  id: string;
  at: string;
  source: 'provider' | 'notification' | 'server';
  /** Provider, state of the message, or the request id under which the server log has the details. */
  subject: string;
  reason: string;
}

// ---- Courses ---------------------------------------------------------------------------------------------------------

const count = (max: number) => z.number().int().min(1).max(max).nullable();

export const CourseInputSchema = z
  .strictObject({
    slug: z
      .string()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .max(60),
    title: LocalizedTextSchema,
    summary: LocalizedTextSchema,
    description: LocalizedTextSchema,
    learningOutcomes: z.array(LocalizedTextSchema).max(30),
    prerequisites: LocalizedTextSchema.nullable(),
    tags: z.array(z.string().trim().min(1).max(40)).max(20),
    minAge: count(99),
    maxAge: count(99),
    durationWeeks: count(260),
    lessonsPerWeek: count(14),
    lessonMinutes: count(600),
    priceMinor: z.number().int().min(0).max(2_000_000_000).nullable(),
    currency: z
      .string()
      .regex(/^[A-Z]{3}$/)
      .nullable(),
    priceVisible: z.boolean(),
    scheduleNote: LocalizedTextSchema.nullable(),
    trialLessonPolicy: LocalizedTextSchema.nullable(),
    evaluationMethod: LocalizedTextSchema.nullable(),
    certificateNote: LocalizedTextSchema.nullable(),
    sortOrder: z.number().int().min(0).max(10_000),
  })
  .refine((c) => c.minAge === null || c.maxAge === null || c.minAge <= c.maxAge, {
    path: ['maxAge'],
    message: 'The highest age is below the lowest age.',
  })
  .refine((c) => !c.priceVisible || (c.priceMinor !== null && c.currency !== null), {
    path: ['priceVisible'],
    message: 'A price and a currency are needed before the price can be shown.',
  });
export type CourseInput = z.infer<typeof CourseInputSchema>;
export type AdminCourse = CourseInput & {
  id: string;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  revision: number;
  updatedAt: string;
};

// ---- Knowledge base --------------------------------------------------------------------------------------------------

export const KnowledgeInputSchema = z.strictObject({
  /** Dotted topic, e.g. `academy.about`, `policy.trial-lesson`, `faq.parking`. */
  topic: z
    .string()
    .regex(/^[a-z0-9-]+(?:\.[a-z0-9-]+)*$/)
    .max(100),
  locale: LocaleSchema,
  title: z.string().trim().min(1).max(200),
  content: z.string().trim().min(1).max(20_000),
  /** After this moment the document is no longer used, until someone confirms it again. */
  validUntil: z.iso.datetime().nullable(),
});
export type KnowledgeInput = z.infer<typeof KnowledgeInputSchema>;

export const KNOWLEDGE_STATUSES = ['DRAFT', 'IN_REVIEW', 'APPROVED', 'RETIRED'] as const;
export type KnowledgeStatus = (typeof KNOWLEDGE_STATUSES)[number];
/** Steps a person can take; which ones are possible depends on the current status. */
export const KnowledgeTransitionSchema = z.strictObject({
  action: z.enum(['submit', 'return', 'approve', 'retire']),
});
export type KnowledgeTransition = z.infer<typeof KnowledgeTransitionSchema>['action'];

export type AdminKnowledgeDocument = KnowledgeInput & {
  id: string;
  version: number;
  status: KnowledgeStatus;
  indexStatus: 'PENDING' | 'INDEXED' | 'FAILED';
  indexError: string | null;
  chunkCount: number;
  /** Chunks that also have a vector; 0 means text search only. */
  embeddedCount: number;
  updatedAt: string;
};

/** What visitors ask first. The receptionist can only answer it once staff have written and approved it. */
export const CORE_TOPICS = [
  'academy.about',
  'contacts.address',
  'contacts.phone',
  'contacts.hours',
  'lessons.format',
  'policy.trial-lesson',
  'policy.payment',
  'policy.certificate',
] as const;
export const COURSE_GAPS = [
  'age',
  'duration',
  'price',
  'schedule',
  'trialLesson',
  'evaluation',
  'certificate',
] as const;

/** What the receptionist cannot answer yet, because nobody has entered or approved it. */
export interface AdminReadiness {
  topics: {
    topic: (typeof CORE_TOPICS)[number];
    /** Only the languages that are switched on. */
    locales: { locale: Locale; state: 'approved' | 'waiting' | 'expired' | 'missing' }[];
  }[];
  publishedCourses: number;
  /** Published courses with facts missing from their card. */
  courses: { id: string; title: string; missing: (typeof COURSE_GAPS)[number][] }[];
}

// ---- Leads, conversations, questions ---------------------------------------------------------------------------------

export const LEAD_STATUSES = ['NEW', 'CONTACTED', 'QUALIFIED', 'CONVERTED', 'LOST'] as const;
export const LeadUpdateSchema = z.strictObject({ status: z.enum(LEAD_STATUSES) });
export const QuestionUpdateSchema = z.strictObject({ resolved: z.boolean() });

export interface AdminLead {
  id: string;
  kind: 'trial-lesson' | 'callback';
  status: (typeof LEAD_STATUSES)[number];
  contactName: string;
  phone: string | null;
  email: string | null;
  preferredLocale: string;
  studentAgeBand: string | null;
  courseTitle: string | null;
  preferredTime: string | null;
  note: string | null;
  consentVersion: string;
  consentAt: string;
  expiresAt: string;
  createdAt: string;
}

export interface AdminConversationSummary {
  id: string;
  locale: string;
  status: 'ACTIVE' | 'HANDED_OFF' | 'CLOSED';
  startedAt: string;
  messageCount: number;
  unknownCount: number;
}

export interface AdminMessage {
  id: string;
  role: 'VISITOR' | 'ASSISTANT' | 'STAFF' | 'SYSTEM';
  text: string;
  grounding: string | null;
  sources: string[];
  provider: string | null;
  createdAt: string;
}

export interface AdminQuestion {
  id: string;
  locale: string;
  text: string;
  resolved: boolean;
  createdAt: string;
}

export interface UsageDay {
  day: string;
  kind: string;
  provider: string;
  calls: number;
  failures: number;
  inputTokens: number;
  outputTokens: number;
  averageMs: number;
}

export interface AdminOverview {
  mode: 'ai' | 'guided';
  /** `lastCall`: how the last real call ended; null = never used, so nobody knows yet whether it works. */
  providers: (ProviderStatus & { lastCall: { at: string; outcome: string } | null })[];
  notifications: NotificationStatus;
  courses: { published: number; total: number };
  knowledge: { approved: number; total: number; notIndexed: number };
  newLeads: number;
  openQuestions: number;
  conversationsToday: number;
  aiTurnsToday: number;
  errorsToday: number;
}
