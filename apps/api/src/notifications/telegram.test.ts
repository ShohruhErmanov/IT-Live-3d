import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadEnv } from '../config/env';
import { createNotifier, missingForNotifications, NotificationError } from './notifier';
import { TelegramNotifier } from './telegram';

afterEach(() => vi.unstubAllGlobals());

const TOKEN = '123456:test-token-that-is-not-real';
const CHAT = '-100200300';

function telegram(answers: Record<string, { status?: number; body: unknown }>) {
  const calls: { method: string; body: Record<string, unknown> }[] = [];
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
    const method = url.split('/').at(-1)!;
    calls.push({ method, body: JSON.parse(init.body as string) as Record<string, unknown> });
    const { status = 200, body } = answers[method]!;
    return Promise.resolve(new Response(JSON.stringify(body), { status }));
  });
  return { calls, notifier: new TelegramNotifier(TOKEN, CHAT) };
}
const chat = (result: object) => ({ body: { ok: true, result } });
const sent = { body: { ok: true, result: { message_id: 5 } } };
const reason = (promise: Promise<unknown>) =>
  promise.then(
    () => 'sent',
    (error: unknown) => {
      expect(String(error)).not.toContain(TOKEN);
      return (error as NotificationError).reason;
    },
  );

describe('Telegram', () => {
  it('writes to a closed chat and accepts only a confirmed message', async () => {
    const { calls, notifier } = telegram({ getChat: chat({ type: 'supergroup' }), sendMessage: sent });
    await notifier.send('Salom');
    expect(calls.map((c) => c.method)).toEqual(['getChat', 'sendMessage']);
    expect(calls[1]!.body).toMatchObject({ chat_id: CHAT, text: 'Salom' });
    const odd = telegram({ getChat: chat({ type: 'private' }), sendMessage: { body: { ok: true } } });
    expect(await reason(odd.notifier.send('x'))).toBe('unavailable');
  });

  it.each([
    { type: 'channel' },
    { type: 'supergroup', username: 'everybody' },
    { type: 'supergroup', active_usernames: ['everybody'] },
  ])('sends nothing where others can read along: %j', async (result) => {
    const { calls, notifier } = telegram({ getChat: chat(result), sendMessage: sent });
    expect(await reason(notifier.send('x'))).toBe('public-chat');
    expect(calls).toHaveLength(1);
  });

  it.each([
    [401, 'auth'],
    [404, 'auth'],
    [403, 'chat-not-found'],
    [400, 'rejected'],
    [500, 'unavailable'],
  ])('names the cause of HTTP %i', async (status, expected) => {
    const { notifier } = telegram({
      getChat: chat({ type: 'private', username: 'director' }),
      sendMessage: { status, body: { ok: false, error_code: status, description: 'x' } },
    });
    expect(await reason(notifier.send('x'))).toBe(expected);
  });

  it('keeps the waiting time that Telegram asks for', async () => {
    const { notifier } = telegram({
      getChat: chat({ type: 'group' }),
      sendMessage: { status: 429, body: { ok: false, parameters: { retry_after: 35 } } },
    });
    await expect(notifier.send('x')).rejects.toMatchObject({ reason: 'rate-limited', retryAfterS: 35 });
  });

  it('does not give the token away when the network fails', async () => {
    vi.stubGlobal('fetch', (url: string) => Promise.reject(new TypeError(`fetch failed ${url}`)));
    expect(await reason(new TelegramNotifier(TOKEN, CHAT).send('x'))).toBe('unavailable');
  });
});

describe('settings', () => {
  it('need all three values, and a number as the chat', () => {
    const env = loadEnv({ NOTIFY_TELEGRAM_BOT_TOKEN: TOKEN });
    expect(createNotifier(env)).toBeNull();
    expect(missingForNotifications(env)).toEqual(['NOTIFY_TELEGRAM_CHAT_ID', 'ADMIN_PUBLIC_URL']);
    const all = { NOTIFY_TELEGRAM_BOT_TOKEN: TOKEN, NOTIFY_TELEGRAM_CHAT_ID: CHAT };
    expect(
      createNotifier(loadEnv({ ...all, ADMIN_PUBLIC_URL: 'https://admin.example.test' })),
    ).not.toBeNull();
    expect(() => loadEnv({ NOTIFY_TELEGRAM_CHAT_ID: '@everybody' })).toThrow('NOTIFY_TELEGRAM_CHAT_ID');
  });
});
