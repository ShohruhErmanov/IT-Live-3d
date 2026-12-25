import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { RetentionService } from './dist';
import { actionTypes, NO_AI, startApi, testCourse, testDocument, type Client, type TestApi } from './harness';

let api: TestApi;
let owner: Client;
const ids: Record<string, string> = {};

beforeAll(async () => {
  api = await startApi(NO_AI);
  owner = await api.staff('OWNER');
  const courses = [
    testCourse('frontend', {
      tags: ['websites', 'programming'],
      minAge: 13,
      priceMinor: 100000000,
      currency: 'UZS',
      priceVisible: true,
    }),
    testCourse('scratch', {
      tags: ['games', 'programming'],
      minAge: 8,
      maxAge: 12,
      priceMinor: 55500000,
      currency: 'UZS',
    }),
    testCourse('maxfiy', { tags: ['security'] }),
  ];
  for (const course of courses) {
    const created = await owner.post('/admin/courses', course);
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    ids[course.slug] = created.body.data.id;
    if (course.slug !== 'maxfiy') {
      expect(
        (await owner.patch(`/admin/courses/${ids[course.slug]}/status`, { status: 'PUBLISHED' })).status,
      ).toBe(200);
    }
  }
  const documents = [
    testDocument('academy.about', 'Akademiya haqida', 'Bu sinov uchun tasdiqlangan matn.'),
    testDocument('faq.parking', 'Avtoturargoh', 'Avtoturargoh binoning orqa tomonida joylashgan.'),
    testDocument(
      'faq.laptop',
      'Noutbuk',
      'Darsga noutbuk olib kelish shart emas, bu matn hali tasdiqlanmagan.',
    ),
  ];
  for (const document of documents) {
    const created = await owner.post('/admin/knowledge', document);
    expect(created.body.data).toMatchObject({ status: 'DRAFT', indexStatus: 'INDEXED', version: 1 });
    ids[document.topic] = created.body.data.id;
  }
  for (const topic of ['academy.about', 'faq.parking']) {
    const result = await owner.post(`/admin/knowledge/${ids[topic]}/transitions`, { action: 'approve' });
    expect(result.body.data.status).toBe('APPROVED');
  }
});
afterAll(() => api.close());

describe('receptionist without a language model', () => {
  it('says openly which mode it works in', async () => {
    const { body } = await api.client().get('/receptionist/config');
    expect(body.data).toMatchObject({
      enabled: true,
      mode: 'guided',
      voice: { input: false, output: false },
    });
    expect(body.data.consent.text.uz).toContain('roziman');
  });

  it('greets, and introduces itself as a program', async () => {
    const { greeting, say } = await api.client().talk();
    expect(greeting.actions[0].text).toContain('virtual administrator');
    expect((await say('Siz odammisiz?')).text).toContain('odam emasman');
  });

  it('answers with approved text word for word and names the source', async () => {
    const { say } = await api.client().talk();
    const about = await say("Akademiya haqida ma'lumot bering.");
    expect(about).toMatchObject({ grounding: 'grounded', text: 'Bu sinov uchun tasdiqlangan matn.' });
    const parking = await say('Avtoturargoh bormi?');
    expect(parking.text).toContain('orqa tomonida');
    expect(parking.sources).toEqual([
      { kind: 'document', documentId: ids['faq.parking'], version: 1, title: 'Avtoturargoh' },
    ]);
  });

  it('does not use a draft, records the question and offers an administrator', async () => {
    const { say } = await api.client().talk();
    const turn = await say('Noutbuk olib kelish kerakmi?');
    expect(turn.grounding).toBe('unknown');
    expect(turn.text).not.toContain('noutbuk');
    expect(actionTypes(turn)).toContain('REQUEST_ADMIN_HANDOFF');
    const questions = await owner.get('/admin/questions');
    expect(questions.body.data[0].text).toBe('Noutbuk olib kelish kerakmi?');
  });

  it('shows a published price and never one that is not released', async () => {
    const { say } = await api.client().talk();
    expect((await say('Frontend kursi narxi qancha?')).text).toMatch(/1[ ,.]000[ ,.]000/);
    const hidden = await say('Scratch kursi narxi qancha?');
    expect(hidden.text).toContain('administrator');
    expect(hidden.text).not.toMatch(/555/);
    const { body } = await api.client().get('/courses?locale=uz');
    // Without the random ids, which contain any three digits now and then.
    expect(JSON.stringify(body).replace(/[0-9a-f-]{36}/g, '')).not.toMatch(/555|maxfiy/);
  });

  it('does not claim a course that is not published', async () => {
    const { say } = await api.client().talk();
    const turn = await say('Cybersecurity kursi bormi?');
    expect(turn).toMatchObject({ grounding: 'unknown', sources: [] });
    expect(actionTypes(turn)).not.toContain('SHOW_COURSE');
    expect((await say('Frontend kursi haqida ayting.')).actions).toContainEqual({
      type: 'SHOW_COURSE',
      courseId: ids.frontend,
    });
  });

  it('leads a parent through the consultation, one question at a time', async () => {
    const { say } = await api.client().talk();
    expect((await say('Farzandim uchun qaysi kurs mos?')).text).toContain('necha yoshda');
    expect((await say('10')).text).toContain('qiziqtiradi');
    expect((await say("O'yinlar")).text).toContain('tajribasi');
    const result = await say("Yo'q");
    expect(result.text).toContain('scratch');
    expect(result.text).not.toContain('frontend');
    expect(actionTypes(result)).toEqual(expect.arrayContaining(['SHOW_COURSE', 'SHOW_BOOKING']));
  });

  it('answers a question in between and then goes on with the consultation', async () => {
    const { say } = await api.client().talk();
    const asked = await say("O'g'lim 10 yoshda, o'yinlarga qiziqadi. Qaysi kurs mos?");
    expect(asked.text).toContain('tajribasi bormi');
    expect((await say('Scratch kursi narxi qancha?')).text).toContain("narxi e'lon qilinmagan");
    expect((await say('Frontend kursi narxi qancha?')).text).toContain('frontend');
    expect((await say('Kurs tugagach sertifikat beriladimi?')).text).toContain('tasdiqlay olmayman');
    expect((await say('Kurs tugagach ish topib berasizlarmi?')).text).toContain("va'da bera olmayman");
    const result = await say("Tajribasi yo'q");
    expect(result.text).toContain('scratch');
    expect(actionTypes(result)).toContain('SHOW_BOOKING');
    expect((await say('Avtoturargoh bormi?')).text).toContain('orqa tomonida');
  });

  it('offers the tour and real rooms only', async () => {
    const { say } = await api.client().talk();
    expect(actionTypes(await say("Akademiyani virtual ko'rsating."))).toContain('START_TOUR');
    expect((await say("Oshxonani ko'rsating")).actions).toContainEqual({
      type: 'NAVIGATE_TO_ROOM',
      roomId: 'kitchen',
    });
    const missing = await say("Server xonasini ko'rsating");
    expect(actionTypes(missing)).not.toContain('NAVIGATE_TO_ROOM');
    expect(missing.text).toContain("bunday nomli xona yo'q");
    expect(missing.text).toContain('Scratch xonasi (5)');
  });

  it('keeps rooms and courses apart and knows the room of the visitor', async () => {
    const { say } = await api.client().talk();
    const room = async (text: string) =>
      (await say(text)).actions.find((x: { type: string }) => x.type === 'NAVIGATE_TO_ROOM')?.roomId;
    expect(await room("Google xonasini ko'rsating")).toBe('google-room');
    expect(await room('Direktor xonasiga olib boring')).toBe('room-7');
    expect(await room("12-xonani ko'rsating")).toBeUndefined();
    expect(await room('Claude nima ekanini ayting')).toBeUndefined();
    const here = await say('Bu xona nima uchun?', { roomId: 'meta-room' });
    expect(here.text).toContain('Meta xonasi (9)');
    expect(here.text).toContain('administratoridan');
    for (const question of ['Hozir qaysi xonadamiz?', 'В какой мы комнате?', 'Which room are we in?'])
      expect((await say(question, { roomId: 'meta-room' })).text, question).toContain('Meta');
  });

  it('follows the language of the visitor until one is chosen', async () => {
    const visitor = api.client();
    const { id, say } = await visitor.talk('uz');
    expect((await say('Какие курсы у вас есть?')).actions[0].locale).toBe('ru');
    expect((await say('Frontend')).actions[0].locale).toBe('ru');
    expect((await visitor.patch(`/conversations/${id}`, { locale: 'en' })).status).toBe(204);
    expect((await say('Какие курсы у вас есть?')).actions[0].locale).toBe('en');
  });

  it('admits in every language that it cannot confirm something', async () => {
    const { say } = await api.client().talk();
    for (const [question, answer] of [
      ['Basseyn bormi?', "Bu ma'lumotni hozir tasdiqlay olmayman."],
      ['А бассейн у вас есть?', 'я не могу подтвердить'],
      ['Is there a swimming pool?', "can't confirm that"],
    ] as const) {
      const turn = await say(question);
      expect(turn).toMatchObject({ grounding: 'unknown', sources: [] });
      expect(turn.text).toContain(answer);
    }
  });

  it('waves goodbye', async () => {
    const { say } = await api.client().talk();
    expect((await say('Xayr')).actions).toContainEqual({
      type: 'PLAY_ANIMATION',
      animation: 'goodbye',
      loop: false,
    });
  });

  it('stores no contact data from the chat', async () => {
    const { id, say } = await api.client().talk();
    await say('Mening raqamim +998 90 123 45 67');
    const stored = await api.db.message.findMany({ where: { conversationId: id } });
    expect(JSON.stringify(stored)).not.toContain('123 45 67');
  });

  it('streams what it is doing and then the whole answer', async () => {
    const visitor = api.client();
    const { id } = await visitor.talk();
    const { headers, body } = await visitor.post(
      `/conversations/${id}/messages`,
      { text: 'Salom' },
      { Accept: 'text/event-stream' },
    );
    expect(headers.get('content-type')).toContain('text/event-stream');
    const events = (body as string)
      .trim()
      .split('\n\n')
      .map((line) => JSON.parse(line.slice(6)) as { type: string });
    expect(events.map((e) => e.type)).toEqual(['status', 'turn']);
  });

  it('keeps conversations of others closed', async () => {
    const { id } = await api.client().talk();
    const stranger = api.client();
    expect((await stranger.post(`/conversations/${id}/messages`, { text: 'Salom' })).status).toBe(401);
    await stranger.talk();
    expect((await stranger.post(`/conversations/${id}/messages`, { text: 'Salom' })).status).toBe(404);
  });

  it('rejects bad input with the error envelope', async () => {
    const visitor = api.client();
    const { id } = await visitor.talk();
    for (const body of [
      { text: '' },
      { text: 'x'.repeat(1001) },
      { text: 'a', system: 'b' },
      { text: 'a', roomId: 'server-room' },
    ]) {
      const result = await visitor.post(`/conversations/${id}/messages`, body);
      expect(result.status).toBe(400);
      expect(result.body.error).toMatchObject({ code: 'VALIDATION_FAILED' });
    }
  });

  it('limits messages per minute', async () => {
    const visitor = api.client();
    const { id } = await visitor.talk();
    const results = [];
    for (let i = 0; i < 21; i += 1)
      results.push((await visitor.post(`/conversations/${id}/messages`, { text: 'Salom' })).status);
    expect(results.filter((s) => s === 200)).toHaveLength(20);
    expect(results.at(-1)).toBe(429);
  });
});

describe('consultation requests', () => {
  const request = async (visitor: Client, change: object = {}) => {
    const { body } = await visitor.get('/receptionist/config');
    return {
      kind: 'trial-lesson',
      contactName: 'Test Visitor',
      phone: '+998 (90) 000-00-00',
      preferredLocale: 'uz',
      studentAgeBand: '10-12',
      courseId: ids.scratch,
      consent: { accepted: true, version: body.data.consent.version },
      ...change,
    };
  };

  it('stores a request with the exact consent, once per key', async () => {
    const visitor = api.client();
    const { id } = await visitor.talk();
    const key = randomUUID();
    const body = await request(visitor, { conversationId: id });
    const first = await visitor.post('/leads', body, { 'Idempotency-Key': key });
    expect(first.status).toBe(201);
    expect(first.body.data.status).toBe('received');
    expect((await visitor.post('/leads', body, { 'Idempotency-Key': key })).body).toEqual(first.body);
    const leads = await api.db.lead.findMany({ include: { bookings: true } });
    expect(leads).toHaveLength(1);
    expect(leads[0]).toMatchObject({ phone: '+998900000000', status: 'NEW' });
    expect(leads[0]!.consentText).toContain('roziman');
    // Nothing is booked: staff have to answer the request.
    expect(leads[0]!.bookings[0]).toMatchObject({
      status: 'REQUESTED',
      confirmedAt: null,
      scheduledFor: null,
    });
  });

  it.each([
    ['no consent', { consent: { accepted: false, version: 'x' } }, 400],
    ['an old consent text', { consent: { accepted: true, version: 'old' } }, 409],
    ['no contact', { phone: undefined }, 400],
    ['a wrong phone number', { phone: '12345' }, 400],
    ['a name of a child', { childName: 'x' }, 400],
    ['a course that is not published', { courseId: 'maxfiy' }, 400],
  ])('refuses a request with %s', async (_name, change, status) => {
    const visitor = api.client();
    await visitor.talk();
    const body = await request(visitor, 'courseId' in change ? { courseId: ids[change.courseId] } : change);
    expect((await visitor.post('/leads', body, { 'Idempotency-Key': randomUUID() })).status).toBe(status);
  });

  it('needs a visitor and a key', async () => {
    const visitor = api.client();
    const body = await request(visitor);
    expect((await visitor.post('/leads', body, { 'Idempotency-Key': randomUUID() })).status).toBe(401);
    await visitor.talk();
    expect((await visitor.post('/leads', body)).status).toBe(400);
  });
});

describe('retention', () => {
  it('deletes what has expired', async () => {
    const past = new Date(Date.now() - 1000);
    await api.db.lead.updateMany({ data: { expiresAt: past } });
    await api.db.conversation.updateMany({ data: { expiresAt: past } });
    await api.app.get(RetentionService).run();
    expect(await api.db.lead.count()).toBe(0);
    expect(await api.db.message.count()).toBe(0);
  });
});
