import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { API_PREFIX, API_VERSION } from '@itla/shared-config';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/all-exceptions.filter';
import { loadEnv } from './config/env';

async function bootstrap(): Promise<void> {
  const env = loadEnv();
  const app = await NestFactory.create(AppModule, {
    logger: env.API_LOG_LEVEL === 'debug' ? ['error', 'warn', 'log', 'debug'] : ['error', 'warn', 'log'],
  });

  app.setGlobalPrefix(`${API_PREFIX}/${API_VERSION}`);
  app.enableCors({ origin: env.API_CORS_ORIGINS, credentials: false });
  app.useGlobalFilters(new AllExceptionsFilter());
  app.enableShutdownHooks();

  await app.listen(env.API_PORT, env.API_HOST);
  Logger.log(
    `API listening on http://${env.API_HOST}:${env.API_PORT}/${API_PREFIX}/${API_VERSION}`,
    'Bootstrap',
  );
}

void bootstrap();
