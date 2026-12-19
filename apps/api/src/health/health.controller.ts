import { Controller, Get } from '@nestjs/common';
import type { HealthResponse } from '@itla/shared-types';

export const API_BUILD_VERSION = process.env.npm_package_version ?? '0.1.0';

/** Liveness probe. Deliberately reports nothing about dependencies or configuration (information disclosure). */
@Controller('health')
export class HealthController {
  @Get()
  getHealth(): HealthResponse {
    return {
      status: 'ok',
      service: 'itla-api',
      version: API_BUILD_VERSION,
      time: new Date().toISOString(),
    };
  }
}
