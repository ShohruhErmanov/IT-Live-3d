import { z } from 'zod';
import { NotificationError, type Notifier } from './notifier';

const TIMEOUT_MS = 10_000;

/** https://core.telegram.org/bots/api#making-requests: every answer has `ok`; failures explain themselves. */
const AnswerSchema = z.object({
  ok: z.boolean(),
  result: z.unknown().optional(),
  parameters: z.object({ retry_after: z.number().optional() }).optional(),
});
const ChatSchema = z.object({
  type: z.string(),
  username: z.string().optional(),
  active_usernames: z.array(z.string()).optional(),
});
const SentSchema = z.object({ message_id: z.number() });

/** A bot that writes to one chat of the staff. */
export class TelegramNotifier implements Notifier {
  readonly id = 'telegram';

  constructor(
    private readonly token: string,
    private readonly chatId: string,
  ) {}

  async send(text: string): Promise<void> {
    await this.refusePublicChat();
    const sent = await this.call('sendMessage', {
      chat_id: this.chatId,
      text,
      link_preview_options: { is_disabled: true },
    });
    if (!SentSchema.safeParse(sent).success) {
      throw new NotificationError('unavailable', 'telegram: delivery was not confirmed');
    }
  }

  /** Asked every time, because a private group can be made public later. */
  private async refusePublicChat(): Promise<void> {
    const chat = ChatSchema.safeParse(await this.call('getChat', { chat_id: this.chatId }));
    if (!chat.success) throw new NotificationError('unavailable', 'telegram: unexpected answer');
    const { type, username, active_usernames: names = [] } = chat.data;
    const closed =
      type === 'private' || (['group', 'supergroup'].includes(type) && !username && !names.length);
    if (!closed) throw new NotificationError('public-chat', 'telegram: the chat is a channel or public');
  }

  private async call(method: string, body: object): Promise<unknown> {
    let response: Response;
    try {
      // The address contains the token, so it must never get into a message or a log.
      response = await fetch(`https://api.telegram.org/bot${this.token}/${method}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      const timeout = error instanceof Error && error.name === 'TimeoutError';
      throw new NotificationError(
        timeout ? 'timeout' : 'unavailable',
        `telegram: ${timeout ? 'no answer in time' : 'not reachable'}`,
      );
    }
    const answer = AnswerSchema.safeParse(await response.json().catch(() => null));
    if (response.ok && answer.success && answer.data.ok) return answer.data.result;
    const { status } = response;
    const message = `telegram: ${method}, HTTP ${status}`;
    if (status === 429) {
      throw new NotificationError('rate-limited', message, answer.data?.parameters?.retry_after);
    }
    // 404 is what Telegram says to an unknown token.
    if (status === 401 || status === 404) throw new NotificationError('auth', message);
    // 403: the bot was removed, blocked or never started in this chat.
    if (status === 403 || (status === 400 && method === 'getChat')) {
      throw new NotificationError('chat-not-found', message);
    }
    throw new NotificationError(status >= 500 || response.ok ? 'unavailable' : 'rejected', message);
  }
}
