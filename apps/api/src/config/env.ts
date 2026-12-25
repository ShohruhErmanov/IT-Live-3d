import { z } from 'zod';
import { DEFAULT_DEV_PORTS } from '@itla/shared-config';
import { OUTPUT_FORMATS } from '../ai/providers/elevenlabs';

/** Empty lines of `.env` mean "not set". */
function optional<T extends z.ZodType>(schema: T) {
  return z.preprocess((v) => (v === '' ? undefined : v), schema.optional());
}

/** Becomes part of a host name, so nothing but a region name may pass. */
const region = z.string().regex(/^[a-z0-9]+$/);

/** Voice ids become part of an address or of SSML. */
const voice = z.string().regex(/^[A-Za-z0-9:-]{1,100}$/);

/**
 * Environment contract of the API. The process refuses to start with an invalid configuration (fail fast) and never
 * logs secret values. An AI provider without its credentials does not stop it: that provider is then switched off and the
 * admin app names what is missing (`providerChoice`).
 */
const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_HOST: z.string().min(1).default('127.0.0.1'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(DEFAULT_DEV_PORTS.api),
  API_CORS_ORIGINS: z
    .string()
    .default(`http://localhost:${DEFAULT_DEV_PORTS.web},http://localhost:${DEFAULT_DEV_PORTS.admin}`)
    .transform((v) =>
      v
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    )
    .pipe(z.array(z.url()).min(1)),
  API_LOG_LEVEL: z.enum(['error', 'warn', 'info', 'debug']).default('info'),
  API_TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),

  // Without a database the API still starts; everything that needs one answers 503.
  DATABASE_URL: optional(z.url({ protocol: /^postgres(ql)?$/ })),
  AUTH_SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(168).default(12),

  AI_LLM_PROVIDER: z.enum(['none', 'anthropic', 'openai']).default('none'),
  AI_LLM_MODEL: optional(z.string()),
  AI_LLM_API_KEY: optional(z.string()),
  AI_LLM_BASE_URL: optional(z.url({ protocol: /^https?$/ })),
  AI_EMBEDDING_PROVIDER: z.enum(['none', 'voyage']).default('none'),
  AI_EMBEDDING_MODEL: optional(z.string()),
  AI_EMBEDDING_API_KEY: optional(z.string()),
  AI_STT_PROVIDER: z.enum(['none', 'azure', 'elevenlabs']).default('none'),
  AI_STT_API_KEY: optional(z.string()),
  AI_STT_MODEL: optional(z.string()),
  AI_STT_REGION: optional(region),
  AI_TTS_PROVIDER: z.enum(['none', 'azure', 'elevenlabs']).default('none'),
  AI_TTS_API_KEY: optional(z.string()),
  AI_TTS_MODEL: optional(z.string()),
  AI_TTS_VOICE_UZ: optional(voice),
  AI_TTS_VOICE_RU: optional(voice),
  AI_TTS_VOICE_EN: optional(voice),
  AI_TTS_REGION: optional(region),

  // ElevenLabs for the voice of the guide. A key switches it on unless AI_TTS_PROVIDER names another provider.
  ELEVENLABS_API_KEY: optional(z.string()),
  ELEVENLABS_VOICE_ID: optional(voice),
  ELEVENLABS_MODEL_ID: optional(z.string().regex(/^[a-z0-9_]{1,60}$/)),
  ELEVENLABS_OUTPUT_FORMAT: optional(
    z.enum(OUTPUT_FORMATS, `One of ${OUTPUT_FORMATS.join(', ')}; browsers cannot play the others`),
  ),
  // Spoken explanations of the rooms are kept here, so that each is paid for once.
  SPEECH_CACHE_DIR: z.string().min(1).default('.cache/speech'),

  // Messages to the staff about new requests. All three are needed; without them the admin app is the only place.
  NOTIFY_TELEGRAM_BOT_TOKEN: optional(z.string().regex(/^\d+:[\w-]{20,}$/)),
  // A number, never an @name: a chat with a public name would be readable for everybody.
  NOTIFY_TELEGRAM_CHAT_ID: optional(z.string().regex(/^-?\d+$/)),
  ADMIN_PUBLIC_URL: optional(z.url({ protocol: /^https?$/ })),

  RETENTION_ANON_SESSION_DAYS: z.coerce.number().int().min(1).max(3650).default(90),
  RETENTION_CONVERSATION_DAYS: z.coerce.number().int().min(1).max(3650).default(180),
  RETENTION_LEAD_DAYS: z.coerce.number().int().min(1).max(3650).default(365),
});

export type ApiEnv = z.infer<typeof EnvSchema>;

/** The ELEVENLABS_* names are a short form of AI_TTS_*; the longer ones win where both are set. */
function withElevenLabs(env: ApiEnv): ApiEnv {
  if (env.AI_STT_PROVIDER === 'elevenlabs') env.AI_STT_API_KEY ??= env.ELEVENLABS_API_KEY;
  if (env.ELEVENLABS_API_KEY && env.AI_TTS_PROVIDER === 'none') env.AI_TTS_PROVIDER = 'elevenlabs';
  if (env.AI_TTS_PROVIDER !== 'elevenlabs') return env;
  env.AI_TTS_API_KEY ??= env.ELEVENLABS_API_KEY;
  env.AI_TTS_MODEL ??= env.ELEVENLABS_MODEL_ID;
  env.AI_TTS_VOICE_UZ ??= env.ELEVENLABS_VOICE_ID;
  env.AI_TTS_VOICE_RU ??= env.ELEVENLABS_VOICE_ID;
  env.AI_TTS_VOICE_EN ??= env.ELEVENLABS_VOICE_ID;
  return env;
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): ApiEnv {
  const parsed = EnvSchema.safeParse(source);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid API environment configuration:\n${problems}`);
  }
  if (
    parsed.data.NODE_ENV === 'production' &&
    parsed.data.API_CORS_ORIGINS.some((o) => o.includes('localhost'))
  ) {
    throw new Error('API_CORS_ORIGINS must not contain localhost origins in production');
  }
  return withElevenLabs(parsed.data);
}

/** Injection token of the checked environment. */
export const ENV = Symbol('ENV');
