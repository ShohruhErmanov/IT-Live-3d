import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { API_PREFIX, API_VERSION } from '@itla/shared-config';
import { loadEnv } from './config/env';
import { loadEnvFile } from './config/load-env-file';
import { createApp } from './create-app';

async function bootstrap(): Promise<void> {
  loadEnvFile();
  const env = loadEnv();
  const app = await createApp(env);
  await app.listen(env.API_PORT, env.API_HOST);
  Logger.log(
    `API listening on http://${env.API_HOST}:${env.API_PORT}/${API_PREFIX}/${API_VERSION}`,
    'Bootstrap',
  );
}

void bootstrap();
