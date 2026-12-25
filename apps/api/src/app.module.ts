import { Module, type DynamicModule } from '@nestjs/common';
import { AdminController } from './admin/admin.controller';
import { AuditService } from './admin/audit.service';
import { ErrorLogService } from './admin/error-log.service';
import { OverviewService } from './admin/overview.service';
import { AI_ADAPTERS, type AiAdapters } from './ai/ai.types';
import { ProviderCheckService } from './ai/provider-check.service';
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
import { NotificationsService } from './notifications/notifications.service';
import { NOTIFIER, type Notifier } from './notifications/notifier';
import { ReceptionistController } from './receptionist/receptionist.controller';
import { SettingsService } from './receptionist/settings.service';
import { RoomsService } from './tour/rooms.service';
import { TourSpeechService } from './tour/tour-speech.service';
import { TourController } from './tour/tour.controller';
import { VisitorsService } from './visitors/visitors.service';
import { VoiceController } from './voice/voice.controller';
import { SpeechService } from './voice/speech.service';
import { VoiceService } from './voice/voice.service';

/** One flat module: the API is small, and every service is used by several others (docs/BACKEND_ARCHITECTURE.md). */
@Module({})
export class AppModule {
  static register(env: ApiEnv, adapters: AiAdapters, notifier: Notifier | null): DynamicModule {
    return {
      module: AppModule,
      controllers: [
        HealthController,
        ReceptionistController,
        CoursesController,
        ConversationsController,
        VoiceController,
        TourController,
        LeadsController,
        AuthController,
        AdminController,
      ],
      providers: [
        { provide: ENV, useValue: env },
        { provide: AI_ADAPTERS, useValue: adapters },
        { provide: NOTIFIER, useValue: notifier },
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
        SpeechService,
        VoiceService,
        RoomsService,
        TourSpeechService,
        LeadsService,
        NotificationsService,
        AuthService,
        OverviewService,
        AuditService,
        ErrorLogService,
        ProviderCheckService,
      ],
    };
  }
}
