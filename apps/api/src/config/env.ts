import { z } from 'zod';
import { DEFAULT_DEV_PORTS } from '@itla/shared-config';

/**
 * Environment contract of the API. The process refuses to start with an invalid configuration (fail fast) and never
 * logs secret values. Only variables needed by implemented features are required; later phases extend this schema.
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
