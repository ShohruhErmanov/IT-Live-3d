import { Inject, Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { ENV, type ApiEnv } from '../config/env';
import { PrismaClient } from '../generated/prisma/client';

/** Connects on first use, so the API also starts while the database is down; requests get 503 until it is back. */
@Injectable()
export class Database extends PrismaClient implements OnApplicationShutdown {
  constructor(@Inject(ENV) env: ApiEnv) {
    super({
      adapter: new PrismaPg({
        // Port 1 refuses at once: "not configured" and "not reachable" look the same to a caller.
        connectionString: env.DATABASE_URL ?? 'postgresql://unset:unset@127.0.0.1:1/unset',
        connectionTimeoutMillis: 5000,
        max: 10,
        // The default of 10 s would open a new connection for nearly every visitor of a quiet site.
        idleTimeoutMillis: 300_000,
      }),
    });
  }

  async onApplicationShutdown(): Promise<void> {
    await this.$disconnect();
  }
}

export function daysFromNow(days: number, now = Date.now()): Date {
  return new Date(now + days * 86_400_000);
}
