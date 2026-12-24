import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Locale } from '@itla/shared-types';
import type { Request, Response } from 'express';
import { createToken, hashToken, readCookie } from '../common/cookies';
import { RateLimiter } from '../common/rate-limiter';
import { ENV, type ApiEnv } from '../config/env';
import { Database, daysFromNow } from '../database/database.service';

const COOKIE = 'itla_vid';

/**
 * Anonymous visitors. A random token in an HttpOnly cookie is the only key to a conversation, so nobody can read one by
 * guessing its id. It is set when a conversation starts, not when the page opens.
 */
@Injectable()
export class VisitorsService {
  constructor(
    private readonly db: Database,
    private readonly limiter: RateLimiter,
    @Inject(ENV) private readonly env: ApiEnv,
  ) {}

  async identify(request: Request): Promise<string> {
    const id = await this.find(request);
    if (!id) throw new UnauthorizedException('Start a conversation first');
    return id;
  }

  async identifyOrCreate(request: Request, response: Response, locale: Locale): Promise<string> {
    const known = await this.find(request);
    const expiresAt = daysFromNow(this.env.RETENTION_ANON_SESSION_DAYS);
    if (known) {
      await this.db.visitor.update({ where: { id: known }, data: { lastSeenAt: new Date(), locale } });
      return known;
    }
    this.limiter.take('visitorIp', request.ip ?? '');
    const { token, hash } = createToken();
    const visitor = await this.db.visitor.create({ data: { anonymousId: hash, locale, expiresAt } });
    response.cookie(COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.env.NODE_ENV === 'production',
      path: '/api',
      expires: expiresAt,
    });
    return visitor.id;
  }

  private async find(request: Request): Promise<string | null> {
    const token = readCookie(request.headers.cookie, COOKIE);
    if (!token) return null;
    const visitor = await this.db.visitor.findFirst({
      where: { anonymousId: hashToken(token), expiresAt: { gt: new Date() } },
      select: { id: true },
    });
    return visitor?.id ?? null;
  }
}
