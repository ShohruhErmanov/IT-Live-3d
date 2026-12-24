import { z } from 'zod';
import { DEFAULT_DEV_PORTS } from '@itla/shared-config';

/** Empty lines of `.env` mean "not set". */
function optional<T extends z.ZodType>(schema: T) {
  return z.preprocess((v) => (v === '' ? undefined : v), schema.optional());
}

/** Becomes part of a host name, so nothing but a region name may pass. */
const region = z.string().regex(/^[a-z0-9]+$/);

/** A chosen provider without its credentials is a mistake that must show at start, not in front of a visitor. */
const REQUIRED_WITH: readonly (readonly [provider: string, needs: readonly string[]])[] = [
  ['AI_EMBEDDING_PROVIDER', ['AI_EMBEDDING_API_KEY']],
  ['AI_STT_PROVIDER', ['AI_STT_API_KEY', 'AI_STT_REGION']],
  ['AI_TTS_PROVIDER', ['AI_TTS_API_KEY', 'AI_TTS_REGION']],
];

/**
 * Environment contract of the API. The process refuses to start with an invalid configuration (fail fast) and never
 * logs secret values. Only variables needed by implemented features are required; later phases extend this schema.
 */
const EnvSchema = z
  .object({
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

    AI_LLM_PROVIDER: z.enum(['none', 'anthropic']).default('none'),
    AI_LLM_MODEL: optional(z.string()),
    AI_LLM_API_KEY: optional(z.string()),
    AI_EMBEDDING_PROVIDER: z.enum(['none', 'voyage']).default('none'),
    AI_EMBEDDING_MODEL: optional(z.string()),
    AI_EMBEDDING_API_KEY: optional(z.string()),
    AI_STT_PROVIDER: z.enum(['none', 'azure']).default('none'),
    AI_STT_API_KEY: optional(z.string()),
    AI_STT_REGION: optional(region),
    AI_TTS_PROVIDER: z.enum(['none', 'azure']).default('none'),
    AI_TTS_API_KEY: optional(z.string()),
    AI_TTS_REGION: optional(region),

    RETENTION_ANON_SESSION_DAYS: z.coerce.number().int().min(1).max(3650).default(90),
    RETENTION_CONVERSATION_DAYS: z.coerce.number().int().min(1).max(3650).default(180),
    RETENTION_LEAD_DAYS: z.coerce.number().int().min(1).max(3650).default(365),
  })
  .superRefine((env, ctx) => {
    const values = env as Record<string, unknown>;
    for (const [provider, needs] of REQUIRED_WITH) {
      if (values[provider] === 'none') continue;
      for (const name of needs) {
        if (!values[name]) ctx.addIssue({ code: 'custom', path: [name], message: `needed by ${provider}` });
      }
    }
  });

export type ApiEnv = z.infer<typeof EnvSchema>;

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
  return parsed.data;
}

/** Injection token of the checked environment. */
export const ENV = Symbol('ENV');
