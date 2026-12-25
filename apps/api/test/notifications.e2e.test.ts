import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Notifier } from '../src/notifications/notifier';
import { NotificationError, NotificationsService, ProviderError } from './dist';
import { FakeAi, startApi, type Client, type TestApi } from './harness';

/** Stands for the messenger; what a test sees here would have been sent. */
const sent: string[] = [];
let failure: Error | null = null;
const notifier: Notifier = {
  id: 'fake',
  send: async (text) => {
    if (failure) throw failure;
    sent.push(text);
    return Promise.resolve();
  },
};
const ai = new FakeAi();
let api: TestApi;
let owner: Client;

beforeAll(async () => {
  api = await startApi(ai.adapters, notifier);
  owner = await api.staff('OWNER');
});
afterAll(() => api.close());
beforeEach(async () => {
  failure = null;
  sent.length = 0;
  await api.db.lead.deleteMany();
});

async function leaveRequest(kind: 'trial-lesson' | 'callback' = 'callback'): Promise<void> {
  const client = api.client();
  await client.talk();
  const { consent } = (await client.get('/receptionist/config')).body.data;
  const body = {
    kind,
    contactName: 'Sinov Tashrifchi',
    phone: '+998901234567',
    preferredLocale: 'uz',
    consent: { version: consent.version, accepted: true },
  };
  const result = await client.post('/leads', body, { 'Idempotency-Key': randomUUID() });
  expect(result.status, JSON.stringify(result.body)).toBe(201);
}
const service = () => api.app.get(NotificationsService);
const stored = () => api.db.notification.findFirstOrThrow();
const settled = (status: string, attempts = 1) =>
  expect.poll(async () => await stored()).toMatchObject({ status, attempts });
const minutesFromNow = (minutes: number) => () => new Date(Date.now() + minutes * 60_000);

describe('messages about new requests', () => {
  it('tell what has come in, but not who asked', async () => {
    await leaveRequest('trial-lesson');
    await settled('DELIVERED');
    expect(sent).toEqual([
      "IT LIVE: yangi so'rov (sinov darsi).\nAdmin panelda ochish: https://admin.example.test/#leads",
    ]);
    const { body } = await owner.get('/admin/overview');
    expect(body.data.notifications).toMatchObject({ configured: true, pending: 0, failed: 0 });
    expect(body.data.notifications.lastDeliveredAt).toBeTruthy();
  });

  it('are tried again later when the messenger does not answer', async () => {
    failure = new NotificationError('timeout', 'fake: no answer in time');
    await leaveRequest();
    await settled('PENDING');
    expect(await stored()).toMatchObject({ lastError: 'timeout', deliveredAt: null });
    failure = null;
    await service().deliverDue();
    expect(sent).toHaveLength(0);
    await service().deliverDue(minutesFromNow(2));
    expect(sent).toHaveLength(1);
    expect(await stored()).toMatchObject({ status: 'DELIVERED', attempts: 2, lastError: null });
  });

  it('wait as long as the messenger demands', async () => {
    failure = new NotificationError('rate-limited', 'fake: too many', 600);
    await leaveRequest();
    await settled('PENDING');
    expect((await stored()).nextAttemptAt.getTime()).toBeGreaterThan(Date.now() + 590_000);
  });

  it('are given up after the last attempt, shown to the staff and sent on demand', async () => {
    failure = new NotificationError('unavailable', 'fake: down');
    await leaveRequest();
    await settled('PENDING');
    for (let i = 1; i < 6; i += 1) await service().deliverDue(minutesFromNow(i * 1000));
    expect(await stored()).toMatchObject({ status: 'FAILED', attempts: 6 });
    expect((await owner.get('/admin/errors')).body.data).toContainEqual(
      expect.objectContaining({ source: 'notification', subject: 'FAILED', reason: 'unavailable' }),
    );
    failure = null;
    expect((await owner.post('/admin/notifications/retry')).body.data).toEqual({ count: 1 });
    await settled('DELIVERED');
  });

  it('are not repeated when only a person can help', async () => {
    failure = new NotificationError('public-chat', 'fake: public');
    await leaveRequest();
    await settled('FAILED');
  });

  it('can be tested, and a failure is named', async () => {
    expect((await owner.post('/admin/notifications/test')).body.data).toEqual({ ok: true });
    expect(sent[0]).toContain('sinov xabari');
    failure = new NotificationError('auth', 'fake: wrong token');
    expect((await owner.post('/admin/notifications/test')).body.data).toEqual({ ok: false, reason: 'auth' });
    const viewer = await api.staff('VIEWER');
    expect((await viewer.post('/admin/notifications/test')).status).toBe(403);
    expect((await viewer.post('/admin/providers/llm/check')).status).toBe(403);
  });
});

describe('providers and errors', () => {
  it('says after a real call whether a provider works', async () => {
    const provider = async (kind: string) =>
      (await owner.get('/admin/overview')).body.data.providers.find((p: { kind: string }) => p.kind === kind);
    expect((await provider('llm')).lastCall).toBeNull();
    ai.answer = () => ({ ok: true });
    expect((await owner.post('/admin/providers/llm/check')).body.data).toMatchObject({ ok: true });
    expect((await provider('llm')).lastCall.outcome).toBe('ok');
    ai.synthesize = () => {
      throw new ProviderError('auth', 'fake: HTTP 401');
    };
    const failed = await owner.post('/admin/providers/text-to-speech/check');
    expect(failed.body.data).toEqual({ ok: false, reason: 'auth' });
    expect((await owner.post('/admin/providers/speech-to-text/check')).body.data).toMatchObject({ ok: true });
    expect((await owner.post('/admin/providers/embedding/check')).status).toBe(503);
    expect((await owner.post('/admin/providers/coffee/check')).status).toBe(400);
    expect((await owner.get('/admin/errors')).body.data[0]).toMatchObject({
      source: 'provider',
      subject: 'TEXT_TO_SPEECH fake:tts',
      reason: 'auth',
    });
  });

  it('keeps an unexpected error with its request id, without what the visitor wrote', async () => {
    ai.answer = () => {
      throw new TypeError('secret text of a visitor');
    };
    const client = api.client();
    const { id } = await client.talk();
    const result = await client.post(`/conversations/${id}/messages`, { text: 'Salom, savolim bor edi' });
    expect(result.status).toBe(500);
    const { requestId } = result.body.error;
    await expect
      .poll(async () => (await owner.get('/admin/errors')).body.data)
      .toContainEqual(expect.objectContaining({ source: 'server', subject: requestId, reason: 'TypeError' }));
    expect(JSON.stringify((await owner.get('/admin/errors')).body)).not.toContain('secret text');
  });
});
