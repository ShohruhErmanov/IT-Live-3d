import { mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { SpeechTiming, StaffRole } from '@itla/shared-types';
import type { AiAdapters, LlmRequest, VoiceStyle } from '../src/ai/ai.types';
import type { Database as DatabaseType } from '../src/database/database.service';
import type { Notifier } from '../src/notifications/notifier';
import { createApp, Database, hashPassword, loadEnv } from './dist';
import { testDatabaseUrl } from './setup-database';

export const ORIGIN = 'http://localhost:5180';
/** Only for accounts inside `itla_test`. */
const TEST_PASSWORD = 'only-for-the-test-database';

/** Adapters under control of a test. They exist here only; the API itself ships no pretend provider. */
export class FakeAi {
  llmCalls: LlmRequest[] = [];
  /** What the "model" answers next; throw to simulate a failure. */
  answer: (request: LlmRequest) => unknown = () => {
    throw new Error('no answer prepared');
  };
  transcribe: () => string = () => '';
  synthesize: (signal?: AbortSignal) => Buffer | Promise<Buffer> = () => Buffer.from('mp3');
  timing: SpeechTiming | null = null;
  spoken: { text: string; locale: string; style?: VoiceStyle }[] = [];

  readonly adapters: AiAdapters = {
    llm: {
      id: 'fake:llm',
      generate: async (request) => {
        this.llmCalls.push(request);
        return {
          output: await Promise.resolve(this.answer(request)),
          usage: { inputTokens: 100, outputTokens: 20, cachedTokens: 0 },
        };
      },
    },
    embedding: null,
    speechToText: { id: 'fake:stt', transcribe: async () => this.transcribe() },
    textToSpeech: {
      id: 'fake:tts',
      voiceFor: (locale) => `voice-${locale}`,
      synthesize: async (text, locale, style, signal) => {
        this.spoken.push({ text, locale, ...(style && { style }) });
        return { audio: await this.synthesize(signal), contentType: 'audio/mpeg', timing: this.timing };
      },
    },
  };
}

export const NO_AI: AiAdapters = { llm: null, embedding: null, speechToText: null, textToSpeech: null };

export interface TestApi {
  app: NestExpressApplication;
  db: DatabaseType;
  client(): Client;
  staff(role: StaffRole): Promise<Client>;
  /** Folder with finished speech. */
  speechCache: string;
  close(): Promise<void>;
}

export async function startApi(adapters: AiAdapters, notifier: Notifier | null = null): Promise<TestApi> {
  const speechCache = mkdtempSync(join(tmpdir(), 'itla-speech-'));
  const env = loadEnv({
    SPEECH_CACHE_DIR: speechCache,
    DATABASE_URL: testDatabaseUrl(),
    API_LOG_LEVEL: 'error',
    NODE_ENV: 'test',
    ADMIN_PUBLIC_URL: 'https://admin.example.test',
  });
  await emptyDatabase(new Database(env));
  const app = await createApp(env, adapters, notifier);
  await app.listen(0, '127.0.0.1');
  const base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}/api/v1`;
  const db = app.get(Database);

  let staffCount = 0;
  return {
    app,
    db,
    client: () => new Client(base),
    async staff(role) {
      staffCount += 1;
      const email = `${role.toLowerCase()}-${staffCount}@example.test`;
      const passwordHash = await hashPassword(TEST_PASSWORD);
      await db.user.create({ data: { email, displayName: `Test ${role}`, role, passwordHash } });
      const client = new Client(base);
      const login = await client.post('/admin/auth/login', { email, password: TEST_PASSWORD });
      if (login.status !== 200) throw new Error(`login failed: ${login.status}`);
      return client;
    },
    speechCache,
    async close() {
      await app.close();
      rmSync(speechCache, { recursive: true });
    },
  };
}

async function emptyDatabase(db: DatabaseType): Promise<void> {
  const [row] = await db.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
  if (row?.name !== 'itla_test') throw new Error('Refusing to empty a database that is not itla_test');
  await db.$executeRaw`TRUNCATE users, audit_logs, courses, knowledge_documents, visitors, leads, provider_usage,
    receptionist_settings, rooms, unanswered_questions, server_errors CASCADE`;
  await db.$disconnect();
}

export interface Result {
  status: number;
  // Tests check the shape themselves.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body: any;
  headers: Headers;
}

/** A browser as far as the API can tell: keeps cookies and sends its origin. */
export class Client {
  cookies = new Map<string, string>();
  origin: string | null = ORIGIN;

  constructor(private readonly base: string) {}

  get = (path: string) => this.send('GET', path);
  post = (path: string, body?: unknown, headers?: Record<string, string>) =>
    this.send('POST', path, body, headers);
  put = (path: string, body?: unknown) => this.send('PUT', path, body);
  patch = (path: string, body?: unknown) => this.send('PATCH', path, body);
  delete = (path: string) => this.send('DELETE', path);

  async send(
    method: string,
    path: string,
    body?: unknown,
    headers: Record<string, string> = {},
  ): Promise<Result> {
    const binary = Buffer.isBuffer(body);
    const response = await fetch(this.base + path, {
      method,
      headers: {
        ...(this.origin && { Origin: this.origin }),
        ...(this.cookies.size > 0 && { Cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ') }),
        ...(body !== undefined && !binary && { 'Content-Type': 'application/json' }),
        ...headers,
      },
      ...(body !== undefined && { body: binary ? new Uint8Array(body) : JSON.stringify(body) }),
    });
    for (const cookie of response.headers.getSetCookie()) {
      const [name, value] = cookie.split(';')[0]!.split('=') as [string, string];
      if (value) this.cookies.set(name, value);
      else this.cookies.delete(name);
    }
    const text = await response.text();
    const json = response.headers.get('content-type')?.includes('json');
    return {
      status: response.status,
      body: json ? (JSON.parse(text) as unknown) : text,
      headers: response.headers,
    };
  }

  /** A POST that the visitor gives up when `signal` aborts. */
  async leave(path: string, signal: AbortSignal, body?: object, headers: object = {}): Promise<void> {
    const cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    await fetch(this.base + path, {
      method: 'POST',
      headers: { Origin: ORIGIN, Cookie: cookie, 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body ?? {}),
      signal,
    })
      .then((response) => response.text())
      .catch(() => undefined);
  }

  /** Starts a conversation and returns a function that sends one message and gives back the turn. */
  async talk(locale = 'uz') {
    const started = await this.post('/conversations', { locale });
    if (started.status !== 201) throw new Error(`start failed: ${JSON.stringify(started.body)}`);
    const id = started.body.data.conversationId as string;
    const say = async (text: string, extra: object = {}) => {
      const result = await this.post(`/conversations/${id}/messages`, { text, ...extra });
      if (result.status !== 200) throw new Error(`message failed: ${JSON.stringify(result.body)}`);
      const turn = result.body.data;
      return { ...turn, text: turn.actions.find((a: { type: string }) => a.type === 'SPEAK').text as string };
    };
    return { id, greeting: started.body.data.greeting, say };
  }
}

const all = (text: string) => ({ uz: text, ru: `${text} (ru)`, en: `${text} (en)` });

/** Invented for the tests and stored in `itla_test` only. */
export function testCourse(slug: string, rest: object = {}) {
  return {
    slug,
    title: all(slug),
    summary: all(`${slug} sinov tavsifi.`),
    description: all(`${slug} sinov uchun to'liq tavsif.`),
    learningOutcomes: [all('Sinov natijasi')],
    prerequisites: null,
    tags: [],
    minAge: null,
    maxAge: null,
    durationWeeks: null,
    lessonsPerWeek: null,
    lessonMinutes: null,
    priceMinor: null,
    currency: null,
    priceVisible: false,
    scheduleNote: null,
    trialLessonPolicy: null,
    evaluationMethod: null,
    certificateNote: null,
    sortOrder: 0,
    ...rest,
  };
}

export function testDocument(topic: string, title: string, content: string, locale = 'uz') {
  return { topic, locale, title, content, validUntil: null };
}

export const actionTypes = (turn: { actions: { type: string }[] }) => turn.actions.map((a) => a.type);
