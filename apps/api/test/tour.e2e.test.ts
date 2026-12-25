import { GUIDED_TOUR } from '@itla/scene-config';
import { PublicTourSchema, type AdminRoom, type PublicTour } from '@itla/shared-types';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ProviderError } from './dist';
import { Client, FakeAi, NO_AI, startApi, type TestApi } from './harness';

const ai = new FakeAi();
let api: TestApi;
let admin: Client;
let settings: Record<string, unknown>;

beforeAll(async () => {
  api = await startApi(ai.adapters);
  admin = await api.staff('ADMIN');
  settings = (await admin.get('/admin/settings')).body.data;
});
afterAll(() => api.close());
beforeEach(async () => {
  ai.spoken = [];
  ai.synthesize = () => Buffer.from('mp3');
  await api.db.room.deleteMany();
  await admin.put('/admin/settings', settings);
});

const tour = async (): Promise<PublicTour> => {
  const { status, body } = await api.client().get('/tour');
  expect(status).toBe(200);
  return PublicTourSchema.parse(body.data);
};
const NOTHING = { name: null, description: null, explanation: null, guideAt: null };
const text = (uz: string) => ({ uz, ru: `${uz} (ru)`, en: `${uz} (en)` });

describe('public tour', () => {
  it('delivers the checked texts while nobody has changed them', async () => {
    const { stops, voice, defaultLocale } = await tour();
    expect(voice).toBe(true);
    expect(defaultLocale).toBe('uz');
    expect(stops.map((stop) => stop.roomId)).toEqual(GUIDED_TOUR.map((stop) => stop.roomId));
    expect(stops[0]!.parts).toEqual(GUIDED_TOUR[0]!.parts.map((part) => part.text));
  });

  it('answers many first visitors at the same time', async () => {
    await api.db.receptionistSettings.deleteMany();
    const answers = await Promise.all(Array.from({ length: 8 }, () => api.client().get('/tour')));
    expect(answers.map((answer) => answer.status)).toEqual(Array(8).fill(200));
  });

  it('speaks a part once and serves it from the file afterwards, also to visitors who ask at the same time', async () => {
    ai.synthesize = () => new Promise((done) => setTimeout(() => done(Buffer.from('spoken')), 50));
    const ask = () => api.client().get('/tour/kitchen/speech/1?locale=ru&v=abc');
    const answers = await Promise.all([ask(), ask(), ask()]);
    answers.push(await ask());
    for (const { status, body, headers } of answers) {
      expect([status, body]).toEqual([200, 'spoken']);
      expect(headers.get('content-type')).toContain('audio/mpeg');
      expect(headers.get('cache-control')).toContain('public');
    }
    expect(ai.spoken).toHaveLength(1);
    const kitchen = GUIDED_TOUR.find((stop) => stop.roomId === 'kitchen')!;
    expect(ai.spoken[0]).toMatchObject({ text: kitchen.parts[1]!.text.ru, locale: 'ru' });
  });

  it('never speaks anything but the texts of the tour', async () => {
    const get = async (path: string) => (await api.client().get(path)).status;
    expect(await get('/tour/server-room/speech/0')).toBe(400);
    expect(await get('/tour/kitchen/speech/99')).toBe(400);
    expect(await get('/tour/kitchen/speech/5')).toBe(404);
    expect(await get('/tour/staircase/speech/0')).toBe(404);
    expect(await get('/tour/kitchen/speech/0?locale=de')).toBe(400);
    expect(ai.spoken).toHaveLength(0);
  });

  it('reports a failed voice and tries again next time', async () => {
    ai.synthesize = () => {
      throw new ProviderError('unavailable', 'fake');
    };
    const ask = () => api.client().get('/tour/hall/speech/0');
    expect((await ask()).status).toBe(502);
    ai.synthesize = () => Buffer.from('works');
    expect((await ask()).status).toBe(200);
  });

  it('delivers the times of the letters to the site and only the sound to an <audio> element', async () => {
    ai.timing = { letters: ['a'], starts: [0], ends: [90] };
    const path = '/tour/apple-room/speech/0';
    const site = await api.client().send('GET', path, undefined, { Accept: 'application/json' });
    expect(site.body.data).toEqual({
      contentType: 'audio/mpeg',
      audio: Buffer.from('mp3').toString('base64'),
      timing: ai.timing,
    });
    expect(site.headers.get('vary')).toContain('Accept');
    expect((await api.client().get(path)).body).toBe('mp3');
    ai.timing = null;
    // From the file, so the times are still there.
    const again = await api.client().send('GET', path, undefined, { Accept: 'application/json' });
    expect(again.body.data.timing.letters).toEqual(['a']);
    expect(ai.spoken).toHaveLength(1);
  });

  it('keeps finished speech as long as the academy wants, and says it again on request', async () => {
    const ask = () => api.client().get('/tour/meta-room/speech/0');
    await ask();
    const before = await tour();
    expect((await admin.post('/admin/speech/renew')).status).toBe(204);
    expect((await tour()).version).not.toBe(before.version);
    await ask();
    await ask();
    expect(ai.spoken).toHaveLength(2);
    await admin.put('/admin/settings', { ...settings, speechCacheDays: 0 });
    await ask();
    await ask();
    expect(ai.spoken).toHaveLength(4);
    const editor = await api.staff('CONTENT_MANAGER');
    expect((await editor.post('/admin/speech/renew')).status).toBe(403);
  });

  it('says figures and names as people do, while the text on the screen stays as it is', async () => {
    const explanation = [text("IT LIVE: 7-xona, 12 ta o'rindiq.")];
    await admin.put('/admin/rooms/kitchen', { ...NOTHING, explanation });
    await admin.put('/admin/settings', { ...settings, pronunciations: 'IT LIVE = Ay Ti Layv' });
    await api.client().get('/tour/kitchen/speech/0');
    expect(ai.spoken[0]!.text).toBe('Ay Ti Layv: yettinchi xona, o‘n ikki ta o‘rindiq.');
    const stop = (await tour()).stops.find(({ roomId }) => roomId === 'kitchen')!;
    expect(stop.parts[0]).toEqual(explanation[0]);
    const wrong = { ...settings, pronunciations: 'without a second part' };
    expect((await admin.put('/admin/settings', wrong)).status).toBe(400);
  });

  it('is only text when staff want the tour without a voice', async () => {
    await admin.put('/admin/settings', { ...settings, tourSpeech: 'text', subtitles: false });
    expect(await tour()).toMatchObject({ voice: false, speech: 'text', subtitles: false });
    expect((await api.client().get('/tour/hall/speech/0')).status).toBe(503);
  });

  it('says that there is no voice when it is switched off or not configured', async () => {
    await admin.put('/admin/settings', { ...settings, voiceEnabled: false });
    expect((await tour()).voice).toBe(false);
    expect((await api.client().get('/tour/hall/speech/0')).status).toBe(503);
  });
});

describe('rooms in the admin app', () => {
  it('changes name, explanation and place of the guide without a new version of the site', async () => {
    const before = await tour();
    const input = {
      ...NOTHING,
      name: text('Katta oshxona'),
      explanation: [text('Birinchi gap.'), text('Ikkinchi gap.')],
      guideAt: { x: -0.6, z: 1.3 },
    };
    const saved = await admin.put('/admin/rooms/kitchen', input);
    expect(saved.status).toBe(200);
    expect(saved.body.data.standard.name.uz).toContain('Oshxona');

    const after = await tour();
    expect(after.version).not.toBe(before.version);
    expect(after.rooms.find((room) => room.id === 'kitchen')?.name.uz).toBe('Katta oshxona');
    const stop = after.stops.find((candidate) => candidate.roomId === 'kitchen')!;
    expect(stop.parts).toHaveLength(2);
    expect(stop.guideAt).toEqual({ x: -0.6, z: 1.3 });
    await api.client().get('/tour/kitchen/speech/1?locale=uz');
    expect(ai.spoken.map((s) => s.text)).toEqual(['Ikkinchi gap.']);
    const { say } = await api.client().talk();
    ai.answer = () => ({});
    expect((await say('Bu xona nima?', { roomId: 'kitchen' })).text).toContain('Katta oshxona');

    await admin.put('/admin/rooms/kitchen', NOTHING);
    expect((await tour()).version).toBe(before.version);
  });

  it('refuses places where nobody can stand', async () => {
    const place = async (id: string, x: number, z: number) =>
      (await admin.put(`/admin/rooms/${id}`, { ...NOTHING, guideAt: { x, z } })).status;
    expect(await place('kitchen', -0.6, 2.4)).toBe(400);
    expect(await place('claude-room', 5, 2.9)).toBe(400);
    expect(await place('staircase', 0, 0)).toBe(400);
    expect(await place('claude-room', 6.5, 4.4)).toBe(200);
  });

  it('changes the order and leaves rooms out', async () => {
    const rooms = (await admin.get('/admin/rooms')).body.data as AdminRoom[];
    const stops = rooms
      .filter((room) => room.tour)
      .map(({ id }) => ({ roomId: id, included: id !== 'room-8' }));
    stops.unshift(stops.pop()!);
    expect((await admin.put('/admin/tour', { stops })).status).toBe(200);
    const order = (await tour()).stops.map((stop) => stop.roomId);
    expect(order[0]).toBe('kitchen');
    expect(order).not.toContain('room-8');
    expect(order).toHaveLength(GUIDED_TOUR.length - 1);

    expect((await admin.put('/admin/tour', { stops: stops.slice(1) })).status).toBe(400);
    const none = stops.map((stop) => ({ ...stop, included: false }));
    expect((await admin.put('/admin/tour', { stops: none })).status).toBe(400);
  });

  it('lets only people who may publish change what visitors hear', async () => {
    const editor = await api.staff('CONTENT_MANAGER');
    expect((await editor.get('/admin/rooms')).status).toBe(200);
    expect((await editor.put('/admin/rooms/hall', NOTHING)).status).toBe(403);
    expect((await editor.put('/admin/tour', { stops: [] })).status).toBe(403);
    expect((await (await api.staff('VIEWER')).get('/admin/rooms')).status).toBe(403);
    expect((await api.client().put('/admin/rooms/hall', NOTHING)).status).toBe(401);
    expect(await api.db.room.count()).toBe(0);
  });

  it('uses the voice settings and records changes without texts', async () => {
    const voice = {
      voiceId: 'abc123',
      voiceSpeed: 0.9,
      voiceStability: 1,
      voiceModel: 'eleven_v3',
      voiceSimilarity: 0.6,
      voiceStyle: 0.2,
    };
    const before = await tour();
    expect((await admin.put('/admin/settings', { ...settings, ...voice })).status).toBe(200);
    expect((await tour()).version).not.toBe(before.version);
    await api.client().get('/tour/reception/speech/0');
    expect(ai.spoken[0]!.style).toEqual({
      voiceId: 'abc123',
      speed: 0.9,
      stability: 1,
      model: 'eleven_v3',
      similarity: 0.6,
      style: 0.2,
    });
    const invalid = { ...settings, locales: ['ru'], defaultLocale: 'uz' };
    expect((await admin.put('/admin/settings', invalid)).status).toBe(400);
    expect((await admin.put('/admin/settings', { ...settings, voiceId: '../x' })).status).toBe(400);

    await admin.put('/admin/rooms/hall', { ...NOTHING, name: text('Yangi nom') });
    const log = await api.db.auditLog.findFirst({ where: { action: 'room.update', entityId: 'hall' } });
    expect(log?.metadata).toEqual({ changed: ['name'] });
  });
});

describe('without a voice', () => {
  it('still delivers the tour', async () => {
    const silent = await startApi(NO_AI);
    try {
      const { body } = await silent.client().get('/tour');
      expect(body.data.voice).toBe(false);
      expect(body.data.stops.length).toBeGreaterThan(10);
    } finally {
      await silent.close();
    }
  });
});
