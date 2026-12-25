import { createRequire } from 'node:module';

// The compiled API, loaded once by Node itself: Nest needs the metadata that only the TypeScript compiler writes, and a
// second copy of a class (as the test runner would make) breaks dependency injection. Types come from the sources.
const load = createRequire(import.meta.url);

export const { createApp } = load('../dist/create-app.js') as typeof import('../src/create-app');
export const { loadEnv } = load('../dist/config/env.js') as typeof import('../src/config/env');
export const { hashPassword } = load('../dist/auth/password.js') as typeof import('../src/auth/password');
export const { ProviderError } = load('../dist/ai/ai.types.js') as typeof import('../src/ai/ai.types');
export const { NotificationError } = load(
  '../dist/notifications/notifier.js',
) as typeof import('../src/notifications/notifier');
export const { NotificationsService } = load(
  '../dist/notifications/notifications.service.js',
) as typeof import('../src/notifications/notifications.service');
export const { Database } = load(
  '../dist/database/database.service.js',
) as typeof import('../src/database/database.service');
export const { RetentionService } = load(
  '../dist/database/retention.service.js',
) as typeof import('../src/database/retention.service');
