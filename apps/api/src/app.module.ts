import { Module } from '@nestjs/common';
import { HealthController } from './health/health.controller';

/**
 * Root module. Feature modules (courses, rooms, conversations, bookings, leads …) are added in Phase 06 following
 * docs/BACKEND_ARCHITECTURE.md. Nothing here pretends to implement them.
 */
@Module({
  controllers: [HealthController],
})
export class AppModule {}
