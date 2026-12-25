import type { ApiEnv } from '../config/env';
import { TelegramNotifier } from './telegram';

/** Way to reach the staff outside of the admin app. */
export interface Notifier {
  /** Name for the log and the admin app, without address or token. */
  readonly id: string;
  /** Resolves only when the service has confirmed that it took the message. */
  send(text: string): Promise<void>;
}
export const NOTIFIER = Symbol('NOTIFIER');

export type NotificationFailure =
  | 'timeout'
  | 'unavailable'
  | 'rate-limited'
  | 'auth'
  | 'chat-not-found'
  /** Anybody could read along: nothing is sent there. */
  | 'public-chat'
  | 'rejected';

/** The only error notifiers throw. Never contains the token or the message. */
export class NotificationError extends Error {
  constructor(
    readonly reason: NotificationFailure,
    message: string,
    /** The service asked to wait this long. */
    readonly retryAfterS = 0,
  ) {
    super(message);
    this.name = 'NotificationError';
  }

  /** Waiting may help. Everything else needs a person who corrects the settings. */
  get temporary(): boolean {
    return ['timeout', 'unavailable', 'rate-limited'].includes(this.reason);
  }
}

const VARIABLES = ['NOTIFY_TELEGRAM_BOT_TOKEN', 'NOTIFY_TELEGRAM_CHAT_ID', 'ADMIN_PUBLIC_URL'] as const;

/** Variables that are still needed; an empty list means that notifications can be sent. */
export function missingForNotifications(env: ApiEnv): string[] {
  return VARIABLES.filter((name) => !env[name]);
}

export function createNotifier(env: ApiEnv): Notifier | null {
  return missingForNotifications(env).length === 0
    ? new TelegramNotifier(env.NOTIFY_TELEGRAM_BOT_TOKEN!, env.NOTIFY_TELEGRAM_CHAT_ID!)
    : null;
}
