import { Injectable, Logger } from '@nestjs/common';
import type { AdminError } from '@itla/shared-types';
import { Database, daysFromNow } from '../database/database.service';

const SHOWN_DAYS = 30;
const SHOWN = 200;

/** Everything that went wrong, in one list for the staff. Only kinds of errors, never what a visitor wrote. */
@Injectable()
export class ErrorLogService {
  private readonly logger = new Logger(ErrorLogService.name);

  constructor(private readonly db: Database) {}

  /** An unexpected error of the server itself. Its details are in the server log under the request id. */
  recordInternal(error: unknown, requestId: string): void {
    const name = error instanceof Error ? error.name : 'Error';
    this.db.serverError
      .create({ data: { requestId, name } })
      .catch((failure: unknown) => this.logger.error(`error record failed: ${String(failure)}`));
  }

  async list(): Promise<AdminError[]> {
    const since = daysFromNow(-SHOWN_DAYS);
    const rows = await this.db.$queryRaw<(Omit<AdminError, 'at'> & { at: Date })[]>`
      SELECT * FROM (
        SELECT id, "createdAt" AS at, 'provider' AS source, kind::text || ' ' || provider AS subject,
               outcome AS reason
          FROM provider_usage WHERE outcome <> 'ok' AND "createdAt" > ${since}
        UNION ALL
        SELECT id, "lastErrorAt", 'notification', status::text, "lastError"
          FROM notifications WHERE "lastErrorAt" > ${since} AND "lastError" IS NOT NULL
        UNION ALL
        SELECT id, "createdAt", 'server', "requestId"::text, name
          FROM server_errors WHERE "createdAt" > ${since}
      ) AS errors ORDER BY at DESC LIMIT ${SHOWN}`;
    return rows.map((row) => ({ ...row, at: row.at.toISOString() }));
  }
}
