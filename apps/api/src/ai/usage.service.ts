import { Injectable, Logger } from '@nestjs/common';
import { Database } from '../database/database.service';
import type { ProviderKind } from '../generated/prisma/enums';
import { ProviderError, type TokenUsage } from './ai.types';

export interface CallRecord extends Partial<TokenUsage> {
  units?: number;
}

/** Records every call to an outside provider: how long, how much, how it ended. Never what was said. */
@Injectable()
export class UsageService {
  private readonly logger = new Logger('Provider');

  constructor(private readonly db: Database) {}

  /** Runs a provider call and records it, whether it works or not. */
  async track<T>(
    kind: ProviderKind,
    provider: string,
    call: () => Promise<{ value: T } & CallRecord>,
  ): Promise<T> {
    const start = performance.now();
    try {
      const { value, ...usage } = await call();
      await this.record(kind, provider, 'ok', performance.now() - start, usage);
      return value;
    } catch (error) {
      if (error instanceof ProviderError) {
        this.logger.warn(error.message);
        await this.record(kind, provider, error.reason, performance.now() - start);
      }
      throw error;
    }
  }

  /** The model answered, but the answer did not pass the checks and was not shown. */
  async recordBlocked(provider: string, reason: string): Promise<void> {
    this.logger.warn(`${provider}: answer blocked (${reason})`);
    await this.record('LLM', provider, 'blocked', 0);
  }

  async aiTurnsToday(): Promise<number> {
    return this.db.providerUsage.count({
      where: { kind: 'LLM', outcome: { not: 'blocked' }, createdAt: { gte: startOfDay() } },
    });
  }

  private async record(
    kind: ProviderKind,
    provider: string,
    outcome: string,
    ms: number,
    usage: CallRecord = {},
  ) {
    // A failed bookkeeping entry must not take the answer away from the visitor.
    await this.db.providerUsage
      .create({ data: { kind, provider, outcome, latencyMs: Math.round(ms), ...usage } })
      .catch((error: unknown) => this.logger.error(`usage record failed: ${String(error)}`));
  }
}

export function startOfDay(now = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}
