/**
 * Runtime constants shared by web, admin and api.
 * Only non-secret, environment-independent values belong here.
 */

export const API_PREFIX = 'api' as const;
export const API_VERSION = 'v1' as const;
/** Base path of every REST endpoint, e.g. `/api/v1/courses`. */
export const API_BASE_PATH = `/${API_PREFIX}/${API_VERSION}` as const;

export const SUPPORTED_LOCALES = ['uz', 'ru', 'en'] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];
export const DEFAULT_LOCALE: SupportedLocale = 'uz';

/** Default local development ports. 3000/5173/5432 are avoided on purpose (see docs/ENVIRONMENT_AUDIT.md). */
export const DEFAULT_DEV_PORTS = {
  web: 5180,
  admin: 5181,
  api: 4000,
  postgres: 5433,
} as const;

export function isSupportedLocale(value: unknown): value is SupportedLocale {
  return typeof value === 'string' && (SUPPORTED_LOCALES as readonly string[]).includes(value);
}
