import { Module, type DynamicModule } from '@nestjs/common';
import { AdminController } from './admin/admin.controller';
import { AuditService } from './admin/audit.service';
import { OverviewService } from './admin/overview.service';
import { AI_ADAPTERS, type AiAdapters } from './ai/ai.types';
import { UsageService } from './ai/usage.service';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { RateLimiter } from './common/rate-limiter';
import { ENV, type ApiEnv } from './config/env';
import { AiResponder } from './conversations/ai-responder';
import { ConversationsController } from './conversations/conversations.controller';
import { ConversationsService } from './conversations/conversations.service';
import { CoursesController } from './courses/courses.controller';
import { CoursesService } from './courses/courses.service';
import { Database } from './database/database.service';
import { RetentionService } from './database/retention.service';
import { HealthController } from './health/health.controller';
import { KnowledgeService } from './knowledge/knowledge.service';
import { LeadsController } from './leads/leads.controller';
import { LeadsService } from './leads/leads.service';
import { ReceptionistController } from './receptionist/receptionist.controller';
import { SettingsService } from './receptionist/settings.service';
import { VisitorsService } from './visitors/visitors.service';
import { VoiceController } from './voice/voice.controller';
import { VoiceService } from './voice/voice.service';

/** One flat module: the API is small, and every service is used by several others (docs/BACKEND_ARCHITECTURE.md). */
@Module({})
export class AppModule {
  static register(env: ApiEnv, adapters: AiAdapters): DynamicModule {
    return {
      module: AppModule,
      controllers: [
        HealthController,
        ReceptionistController,
        CoursesController,
        ConversationsController,
        VoiceController,
        LeadsController,
        AuthController,
        AdminController,
      ],
      providers: [
        { provide: ENV, useValue: env },
        { provide: AI_ADAPTERS, useValue: adapters },
        Database,
        RetentionService,
        RateLimiter,
        UsageService,
        SettingsService,
        CoursesService,
        KnowledgeService,
        AiResponder,
        ConversationsService,
        VisitorsService,
        VoiceService,
        LeadsService,
        AuthService,
        OverviewService,
        AuditService,
      ],
    };
  }
}
