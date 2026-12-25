import {
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import type { NotificationStatus } from '@itla/shared-types';
import { isDatabaseUnavailable } from '../common/database-errors';
import { ENV, type ApiEnv } from '../config/env';
import { Database } from '../database/database.service';
import type { LeadSource } from '../generated/prisma/enums';
import {
  missingForNotifications,
  NotificationError,
  NOTIFIER,
  type NotificationFailure,
  type Notifier,
} from './notifier';

const POLL_MS = 30_000;
/** Longer than a delivery can take: afterwards the message counts as not sent and is tried again. */
const CLAIM_MS = 60_000;
/** Pauses after a failed attempt, in minutes. After the last one the message is given up and shown to the staff. */
const RETRY_MINUTES = [1, 5, 30, 120, 720];

/**
 * Tells the staff about new requests. The message is stored together with the request, so it survives a restart and an
 * outage; it says that there is something to do, never who asked.
 */
@Injectable()
export class NotificationsService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger('Notifications');
  private timer?: NodeJS.Timeout;
  private running: Promise<void> | null = null;

  constructor(
    private readonly db: Database,
    @Inject(NOTIFIER) private readonly notifier: Notifier | null,
    @Inject(ENV) private readonly env: ApiEnv,
  ) {}

  /** Without a way to send, nothing is queued: old messages would otherwise all arrive on the day it is set up. */
  get enabled(): boolean {
    return this.notifier !== null;
  }

  onApplicationBootstrap(): void {
    if (!this.enabled) return;
    void this.deliverDue();
    this.timer = setInterval(() => void this.deliverDue(), POLL_MS);
    this.timer.unref();
  }

  async onApplicationShutdown(): Promise<void> {
    clearInterval(this.timer);
    await this.running;
  }

  /** Sends everything that is due. Never throws: a request is safe in the database, whatever happens here. */
  async deliverDue(now = () => new Date()): Promise<void> {
    // A request that comes in during a round is sent in the next one.
    if (this.running) await this.running;
    this.running ??= this.round(now).finally(() => (this.running = null));
    await this.running;
  }

  private async round(now: () => Date): Promise<void> {
    if (!this.notifier) return;
    try {
      const due = await this.db.notification.findMany({
        where: { status: 'PENDING', nextAttemptAt: { lte: now() } },
        include: { lead: { select: { source: true } } },
        orderBy: { createdAt: 'asc' },
        take: 20,
      });
      for (const { id, attempts, lead } of due) {
        // With two servers only one of them gets the message.
        const claimed = await this.db.notification.updateMany({
          where: { id, status: 'PENDING', attempts },
          data: { attempts: attempts + 1, nextAttemptAt: new Date(now().getTime() + CLAIM_MS) },
        });
        if (claimed.count === 1) await this.deliver(this.notifier, id, attempts, lead.source, now());
      }
    } catch (error) {
      this.logger.warn(isDatabaseUnavailable(error) ? 'Skipped, no database' : `Failed: ${String(error)}`);
    }
  }

  private async deliver(notifier: Notifier, id: string, attempts: number, source: LeadSource, now: Date) {
    const what = source === 'BOOKING_FORM' ? 'sinov darsi' : "administrator bog'lanishi";
    try {
      await notifier.send(`IT LIVE: yangi so'rov (${what}).\nAdmin panelda ochish: ${this.leadsUrl()}`);
      await this.db.notification.update({
        where: { id },
        data: { status: 'DELIVERED', deliveredAt: now, lastError: null },
      });
    } catch (error) {
      if (!(error instanceof NotificationError)) throw error;
      const pause = RETRY_MINUTES[attempts];
      const again = error.temporary && pause !== undefined;
      this.logger.warn(`${error.message}; ${again ? 'will be tried again' : 'given up'}`);
      await this.db.notification.update({
        where: { id },
        data: {
          lastError: error.reason,
          lastErrorAt: now,
          ...(again
            ? { nextAttemptAt: new Date(now.getTime() + Math.max(pause * 60, error.retryAfterS) * 1000) }
            : { status: 'FAILED' }),
        },
      });
    }
  }

  async status(): Promise<NotificationStatus> {
    const [pending, failed, last] = await Promise.all([
      this.db.notification.count({ where: { status: 'PENDING' } }),
      this.db.notification.count({ where: { status: 'FAILED' } }),
      this.db.notification.aggregate({ _max: { deliveredAt: true } }),
    ]);
    return {
      configured: this.enabled,
      missing: missingForNotifications(this.env),
      pending,
      failed,
      lastDeliveredAt: last._max.deliveredAt?.toISOString() ?? null,
    };
  }

  /** Sends a message now, so that the staff see whether the settings are right. Returns the reason if they are not. */
  async test(): Promise<NotificationFailure | null> {
    if (!this.notifier) throw new ServiceUnavailableException('Notifications are not set up');
    try {
      await this.notifier.send(`IT LIVE: sinov xabari. Xabarnomalar ishlayapti.\n${this.leadsUrl()}`);
      return null;
    } catch (error) {
      if (error instanceof NotificationError) return error.reason;
      throw error;
    }
  }

  /** After the settings have been corrected. */
  async retryFailed(): Promise<number> {
    const { count } = await this.db.notification.updateMany({
      where: { status: 'FAILED' },
      data: { status: 'PENDING', attempts: 0, nextAttemptAt: new Date() },
    });
    void this.deliverDue();
    return count;
  }

  private leadsUrl(): string {
    return `${this.env.ADMIN_PUBLIC_URL?.replace(/\/$/, '')}/#leads`;
  }
}
