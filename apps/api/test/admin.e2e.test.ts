import { STAFF_ROLES, type StaffRole } from '@itla/shared-types';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FakeAi, startApi, testCourse, testDocument, type Client, type TestApi } from './harness';

let api: TestApi;
const staff = {} as Record<StaffRole, Client>;

beforeAll(async () => {
  api = await startApi(new FakeAi().adapters);
  for (const role of STAFF_ROLES) staff[role] = await api.staff(role);
});
afterAll(() => api.close());

describe('staff login', () => {
  it('sets a cookie that scripts cannot read and stores only a hash', async () => {
    const visitor = api.client();
    const result = await visitor.post('/admin/auth/login', {
      email: 'owner-1@example.test',
      password: 'only-for-the-test-database',
    });
    expect(result.headers.getSetCookie()[0]).toMatch(/HttpOnly; SameSite=Strict/);
    const token = visitor.cookies.get('itla_staff')!;
    expect(await api.db.staffSession.count({ where: { tokenHash: token } })).toBe(0);
    expect(result.headers.get('cache-control')).toBe('no-store');
    expect(result.headers.get('x-content-type-options')).toBe('nosniff');
    expect(JSON.stringify(result.body)).not.toMatch(/argon2|password/i);
    expect((await visitor.post('/admin/auth/logout')).status).toBe(204);
    visitor.cookies.set('itla_staff', token);
    expect((await visitor.get('/admin/auth/me')).status).toBe(401);
  });

  it('gives the same answer for a wrong password and an unknown account, and then blocks', async () => {
    const visitor = api.client();
    const wrong = await visitor.post('/admin/auth/login', { email: 'viewer-5@example.test', password: 'x' });
    const unknown = await visitor.post('/admin/auth/login', { email: 'nobody@example.test', password: 'x' });
    expect([wrong.status, unknown.status]).toEqual([401, 401]);
    expect(wrong.body.error.message).toBe(unknown.body.error.message);
    for (let i = 0; i < 4; i += 1)
      await visitor.post('/admin/auth/login', { email: 'nobody@example.test', password: 'x' });
    expect(
      (await visitor.post('/admin/auth/login', { email: 'nobody@example.test', password: 'x' })).status,
    ).toBe(429);
  });

  it('rejects changes from other websites', async () => {
    const attacker = api.client();
    attacker.cookies = staff.OWNER.cookies;
    for (const origin of ['https://evil.example', null]) {
      attacker.origin = origin;
      expect((await attacker.post('/admin/courses', testCourse('evil'))).status).toBe(403);
    }
  });

  it('locks a blocked account out at once', async () => {
    const client = await api.staff('ADMIN');
    expect((await client.get('/admin/overview')).status).toBe(200);
    await api.db.user.updateMany({ where: { displayName: 'Test ADMIN' }, data: { isActive: false } });
    expect((await client.get('/admin/overview')).status).toBe(401);
    await api.db.user.updateMany({ data: { isActive: true } });
  });
});

describe('roles', () => {
  const settings = {
    enabled: true,
    aiEnabled: true,
    voiceEnabled: true,
    locales: ['uz', 'ru', 'en'],
    defaultLocale: 'uz',
    voiceId: '',
    voiceSpeed: 1,
    voiceStability: 0.5,
    voiceModel: '',
    voiceSimilarity: 0.75,
    voiceStyle: 0,
    pronunciations: '',
    subtitles: true,
    tourSpeech: 'auto',
    greeting: null,
    speechCacheDays: 90,
    extraInstructions: '',
    dailyAiTurns: 500,
  };

  it.each([
    ['GET', '/admin/overview', undefined, STAFF_ROLES],
    ['GET', '/admin/settings', undefined, ['OWNER', 'ADMIN']],
    ['PUT', '/admin/settings', settings, ['OWNER', 'ADMIN']],
    ['GET', '/admin/courses', undefined, ['OWNER', 'ADMIN', 'CONTENT_MANAGER']],
    ['GET', '/admin/knowledge', undefined, ['OWNER', 'ADMIN', 'CONTENT_MANAGER']],
    ['GET', '/admin/questions', undefined, ['OWNER', 'ADMIN', 'CONTENT_MANAGER']],
    ['GET', '/admin/leads', undefined, ['OWNER', 'ADMIN', 'SALES_MANAGER']],
    ['GET', '/admin/conversations', undefined, ['OWNER', 'ADMIN', 'SALES_MANAGER']],
  ] as const)('%s %s', async (method, path, body, allowed) => {
    expect((await api.client().send(method, path, body)).status).toBe(method === 'GET' ? 401 : 401);
    for (const role of STAFF_ROLES) {
      const expected = (allowed as readonly string[]).includes(role) ? 200 : 403;
      expect((await staff[role].send(method, path, body)).status, role).toBe(expected);
    }
  });

  it('lets a content manager write but not publish', async () => {
    const editor = staff.CONTENT_MANAGER;
    const course = (await editor.post('/admin/courses', testCourse('draft'))).body.data;
    expect((await editor.patch(`/admin/courses/${course.id}/status`, { status: 'PUBLISHED' })).status).toBe(
      403,
    );
    await staff.ADMIN.patch(`/admin/courses/${course.id}/status`, { status: 'PUBLISHED' });
    expect((await editor.put(`/admin/courses/${course.id}`, testCourse('draft'))).status).toBe(403);

    const document = (await editor.post('/admin/knowledge', testDocument('faq.x', 'X', 'Matn.'))).body.data;
    expect(
      (await editor.post(`/admin/knowledge/${document.id}/transitions`, { action: 'submit' })).status,
    ).toBe(200);
    expect(
      (await editor.post(`/admin/knowledge/${document.id}/transitions`, { action: 'approve' })).status,
    ).toBe(403);
    expect(
      (await staff.OWNER.post(`/admin/knowledge/${document.id}/transitions`, { action: 'approve' })).status,
    ).toBe(200);
  });
});

describe('content', () => {
  it('replaces an approved text only by approving a new version', async () => {
    const { OWNER } = staff;
    const approve = (id: string) => OWNER.post(`/admin/knowledge/${id}/transitions`, { action: 'approve' });
    const first = (await OWNER.post('/admin/knowledge', testDocument('faq.y', 'Y', 'Birinchi.'))).body.data;
    await approve(first.id);
    expect(
      (await OWNER.put(`/admin/knowledge/${first.id}`, testDocument('faq.y', 'Y', 'Boshqa.'))).status,
    ).toBe(409);
    const second = (await OWNER.post('/admin/knowledge', testDocument('faq.y', 'Y', 'Ikkinchi.'))).body.data;
    expect(second.version).toBe(2);
    await approve(second.id);
    const list = (await OWNER.get('/admin/knowledge')).body.data as { id: string; status: string }[];
    expect(list.find((d) => d.id === first.id)!.status).toBe('RETIRED');
    expect(list.find((d) => d.id === second.id)!.status).toBe('APPROVED');
  });

  it('names what the receptionist cannot answer yet', async () => {
    const { OWNER, CONTENT_MANAGER, VIEWER } = staff;
    const created = await OWNER.post('/admin/courses', testCourse('gaps', { minAge: 10, durationWeeks: 8 }));
    await OWNER.patch(`/admin/courses/${created.body.data.id}/status`, { status: 'PUBLISHED' });
    const { body } = await CONTENT_MANAGER.get('/admin/readiness');
    expect(body.data.topics[0].topic).toBe('academy.about');
    expect(body.data.courses.find((c: { title: string }) => c.title === 'gaps').missing).toEqual([
      'price',
      'schedule',
      'trialLesson',
      'evaluation',
      'certificate',
    ]);
    expect((await VIEWER.get('/admin/readiness')).status).toBe(403);
  });

  it('indexes everything again in the background', async () => {
    const { OWNER, CONTENT_MANAGER } = staff;
    expect((await CONTENT_MANAGER.post('/admin/knowledge/index')).status).toBe(403);
    const started = await OWNER.post('/admin/knowledge/index');
    expect(started.status).toBe(202);
    expect(started.body.data.documents).toBeGreaterThan(0);
  });

  it('refuses contradictory course data and a used slug', async () => {
    const { OWNER } = staff;
    expect((await OWNER.post('/admin/courses', testCourse('a', { minAge: 12, maxAge: 8 }))).status).toBe(400);
    expect((await OWNER.post('/admin/courses', testCourse('a', { priceVisible: true }))).status).toBe(400);
    expect((await OWNER.post('/admin/courses', testCourse('a'))).status).toBe(201);
    expect((await OWNER.post('/admin/courses', testCourse('a'))).status).toBe(409);
  });

  it('reports providers by name and writes an audit trail', async () => {
    const { body } = await staff.OWNER.get('/admin/overview');
    expect(body.data.providers).toContainEqual({
      kind: 'llm',
      selected: null,
      missing: [],
      id: 'fake:llm',
      configured: true,
      lastCall: null,
    });
    expect(body.data.notifications).toMatchObject({ configured: false, missing: expect.any(Array) });
    const actions = (await api.db.auditLog.findMany()).map((a) => a.action);
    expect(actions).toEqual(
      expect.arrayContaining([
        'staff.login',
        'course.create',
        'course.status',
        'knowledge.approve',
        'settings.update',
        'lead.list',
      ]),
    );
  });
});
