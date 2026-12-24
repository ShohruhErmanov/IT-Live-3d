import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import { API_PREFIX, API_VERSION } from '@itla/shared-config';
import { RECEPTIONIST_LIMITS } from '@itla/shared-types';
import type { AiAdapters } from './ai/ai.types';
import { createAdapters } from './ai/create-adapters';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/all-exceptions.filter';
import type { ApiEnv } from './config/env';

/** Builds the API without listening, so that tests run exactly what `main.ts` runs, with their own adapters. */
export async function createApp(
  env: ApiEnv,
  adapters: AiAdapters = createAdapters(env),
): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule.register(env, adapters), {
    logger: {
      error: ['error'],
      warn: ['error', 'warn'],
      info: ['error', 'warn', 'log'],
      debug: ['error', 'warn', 'log', 'debug'],
    }[env.API_LOG_LEVEL] as ('error' | 'warn' | 'log' | 'debug')[],
  });
  app.setGlobalPrefix(`${API_PREFIX}/${API_VERSION}`);
  app.set('trust proxy', env.API_TRUST_PROXY);
  app.disable('x-powered-by');
  // Answers can hold conversations and contact data: no cache may keep them, and no browser may guess another type.
  app.use((_request: Request, response: Response, next: NextFunction) => {
    response.set({
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
    });
    next();
  });
  app.useBodyParser('raw', { type: 'audio/wav', limit: RECEPTIONIST_LIMITS.maxAudioBytes });
  // The visitor and staff cookies need credentials; origins are an explicit list, never a wildcard.
  app.enableCors({ origin: env.API_CORS_ORIGINS, credentials: true, maxAge: 600 });
  app.useGlobalFilters(new AllExceptionsFilter());
  app.enableShutdownHooks();
  return app;
}
