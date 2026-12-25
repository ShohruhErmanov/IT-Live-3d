import { HttpException, HttpStatus, Injectable } from '@nestjs/common';

export interface RateLimit {
  max: number;
  windowMs: number;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** Limits per visitor or staff account (`key`) and, more generous, per network address (schools share one). */
export const LIMITS = {
  conversationStart: { max: 10, windowMs: HOUR },
  conversationStartIp: { max: 60, windowMs: HOUR },
  message: { max: 20, windowMs: MINUTE },
  messageDay: { max: 200, windowMs: 24 * HOUR },
  messageIp: { max: 80, windowMs: MINUTE },
  /** Recordings to be recognised. */
  audio: { max: 10, windowMs: MINUTE },
  audioIp: { max: 40, windowMs: MINUTE },
  /** Every answer is spoken, so as many as there may be messages. */
  speech: { max: 20, windowMs: MINUTE },
  speechIp: { max: 80, windowMs: MINUTE },
  /** Prepared texts from the cache; a whole tour is about 40 of them. */
  tourSpeechIp: { max: 240, windowMs: MINUTE },
  lead: { max: 5, windowMs: HOUR },
  leadIp: { max: 20, windowMs: HOUR },
  login: { max: 5, windowMs: 15 * MINUTE },
  loginIp: { max: 30, windowMs: 15 * MINUTE },
  visitorIp: { max: 60, windowMs: HOUR },
} as const satisfies Record<string, RateLimit>;

/**
 * Counts requests in the memory of this process. Addresses are never written to the database or the log. With more than
 * one API process this has to move to a shared store.
 */
@Injectable()
export class RateLimiter {
  private readonly windows = new Map<string, { count: number; resetsAt: number }>();

  /** Throws 429 once the limit is used up. */
  take(name: keyof typeof LIMITS, key: string, now = Date.now()): void {
    const limit = LIMITS[name];
    const id = `${name}:${key}`;
    const window = this.windows.get(id);
    if (!window || window.resetsAt <= now) {
      if (this.windows.size > 20_000) this.forgetExpired(now);
      this.windows.set(id, { count: 1, resetsAt: now + limit.windowMs });
      return;
    }
    if (window.count >= limit.max) {
      throw new HttpException('Too many requests, please wait a moment', HttpStatus.TOO_MANY_REQUESTS);
    }
    window.count += 1;
  }

  /** After a success the failed attempts no longer count. */
  clear(name: keyof typeof LIMITS, key: string): void {
    this.windows.delete(`${name}:${key}`);
  }

  private forgetExpired(now: number): void {
    for (const [id, window] of this.windows) if (window.resetsAt <= now) this.windows.delete(id);
  }
}
