import { Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { isDatabaseUnavailable } from '../common/database-errors';
import { SpeechService } from '../voice/speech.service';
import { Database, daysFromNow } from './database.service';

const DAY_MS = 86_400_000;
/** Usage records hold no personal data; a year of history is enough to compare costs. */
const USAGE_DAYS = 400;
const ERROR_DAYS = 90;

/** Deletes what has passed its retention date: at start and then once a day. */
@Injectable()
export class RetentionService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(RetentionService.name);
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly db: Database,
    private readonly speech: SpeechService,
  ) {}

  onApplicationBootstrap(): void {
    void this.run();
    this.timer = setInterval(() => void this.run(), DAY_MS);
    this.timer.unref();
  }

  onApplicationShutdown(): void {
    clearInterval(this.timer);
  }

  async run(now = new Date()): Promise<void> {
    const expired = { where: { expiresAt: { lte: now } } };
    try {
      const results = await this.db.$transaction([
        this.db.lead.deleteMany(expired),
        this.db.unansweredQuestion.deleteMany(expired),
        this.db.conversation.deleteMany(expired),
        this.db.visitor.deleteMany(expired),
        this.db.staffSession.deleteMany(expired),
        this.db.providerUsage.deleteMany({
          where: { createdAt: { lt: daysFromNow(-USAGE_DAYS, now.getTime()) } },
        }),
        this.db.serverError.deleteMany({
          where: { createdAt: { lt: daysFromNow(-ERROR_DAYS, now.getTime()) } },
        }),
      ]);
      const deleted = results.reduce((sum, r) => sum + r.count, 0);
      await this.speech.cleanUp();
      if (deleted > 0) this.logger.log(`Deleted ${deleted} expired records`);
    } catch (error) {
      this.logger.warn(
        isDatabaseUnavailable(error)
          ? 'Skipped, no database'
          : `Failed: ${error instanceof Error ? error.message : ''}`,
      );
    }
  }
}
