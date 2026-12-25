import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import { API_PREFIX, API_VERSION } from '@itla/shared-config';
import { PROVIDER_KINDS, RECEPTIONIST_LIMITS } from '@itla/shared-types';
import { ErrorLogService } from './admin/error-log.service';
import type { AiAdapters } from './ai/ai.types';
import { createAdapters, providerChoice } from './ai/create-adapters';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/all-exceptions.filter';
import type { ApiEnv } from './config/env';
import { createNotifier, missingForNotifications, type Notifier } from './notifications/notifier';

/** Builds the API without listening, so that tests run exactly what `main.ts` runs, with their own adapters. */
export async function createApp(
  env: ApiEnv,
  adapters: AiAdapters = createAdapters(env),
  notifier: Notifier | null = createNotifier(env),
): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule.register(env, adapters, notifier), {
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
  app.useGlobalFilters(new AllExceptionsFilter(app.get(ErrorLogService)));
  app.enableShutdownHooks();
  for (const kind of PROVIDER_KINDS) {
    const { selected, missing } = providerChoice(env, kind);
    if (missing.length > 0)
      Logger.warn(`${kind}: "${selected}" is switched off, missing ${missing.join(', ')}`, 'Provider');
  }
  logVoice(env, adapters);
  const missing = missingForNotifications(env);
  if (env.NOTIFY_TELEGRAM_BOT_TOKEN && missing.length > 0)
    Logger.warn(`Telegram messages are switched off, missing ${missing.join(', ')}`, 'Notifications');
  return app;
}

/** Whether she can talk is the first thing to know when she does not. Names of variables only, never their values. */
function logVoice(env: ApiEnv, { textToSpeech }: AiAdapters): void {
  if (textToSpeech) return Logger.log(`Voice: ${textToSpeech.id}`, 'Provider');
  if (providerChoice(env, 'text-to-speech').selected) return;
  const stray = env.ELEVENLABS_VOICE_ID ? 'ELEVENLABS_VOICE_ID is set, but ' : '';
  Logger.warn(`No voice, answers are only written: ${stray}ELEVENLABS_API_KEY is empty`, 'Provider');
}
