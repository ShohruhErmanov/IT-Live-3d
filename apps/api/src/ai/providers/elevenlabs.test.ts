import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { VoiceStyle } from '../ai.types';
import { ElevenLabsTextToSpeech } from './elevenlabs';

/*
 * A stand-in for ElevenLabs on this computer: it answers in the documented shapes over a real connection. These tests show that the
 * adapter keeps to the documentation. They say nothing about the real service, its voices or their Uzbek.
 */
interface Asked {
  path: string;
  key: string | undefined;
  body: Record<string, unknown>;
}
type Answer = (response: ServerResponse, request: IncomingMessage) => void;

let server: Server;
let asked: Asked[];
let answers: Answer[];
let tts: ElevenLabsTextToSpeech;

beforeEach(async () => {
  asked = [];
  answers = [];
  server = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk: Buffer) => (body += chunk.toString()));
    request.on('end', () => {
      asked.push({
        path: request.url!,
        key: request.headers['xi-api-key'] as string | undefined,
        body: JSON.parse(body) as Record<string, unknown>,
      });
      // The last answer stays valid.
      (answers.length > 1 ? answers.shift()! : answers[0]!)(response, request);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;
  tts = new ElevenLabsTextToSpeech('secret-key', { uz: 'voiceU', ru: 'voiceR', en: 'voiceE' }, { baseUrl });
});
afterEach(() => {
  server.closeAllConnections();
  server.close();
});

const json =
  (status: number, body: unknown, headers: Record<string, string> = {}): Answer =>
  (response) =>
    response.writeHead(status, { 'content-type': 'application/json', ...headers }).end(JSON.stringify(body));
const error = (status: number, code: string, headers?: Record<string, string>) =>
  json(status, { detail: { type: 'x', code, message: 'may repeat the text' } }, headers);
const letters = (text: string) => ({
  characters: [...text],
  character_start_times_seconds: [...text].map((_, i) => i / 10),
  character_end_times_seconds: [...text].map((_, i) => (i + 1) / 10),
});
const spoken = (text: string, normalized = text) =>
  json(200, {
    audio_base64: Buffer.from('sound').toString('base64'),
    alignment: letters(text),
    normalized_alignment: letters(normalized),
  });

describe('ElevenLabs adapter with a stand-in server', () => {
  it('asks for the sound and the times of the letters', async () => {
    answers = [spoken('12', 'on')];
    const speech = await tts.synthesize('12', 'uz');
    expect(speech.audio.toString()).toBe('sound');
    // The letters that are heard, not those that were written.
    expect(speech.timing).toEqual({ letters: ['o', 'n'], starts: [0, 100], ends: [100, 200] });
    expect(asked).toEqual([
      {
        path: '/v1/text-to-speech/voiceU/with-timestamps?output_format=mp3_44100_64',
        key: 'secret-key',
        body: { text: '12', model_id: 'eleven_v4_turbo', language_code: 'uz' },
      },
    ]);
  });

  it.each(['uz', 'ru', 'en'] as const)('sends text in the language %s to its own voice', async (locale) => {
    const text = { uz: 'O‘g‘lingiz va Frontend', ru: 'Здравствуйте', en: 'Hello' }[locale];
    answers = [spoken(text)];
    await tts.synthesize(text, locale);
    expect(asked[0]!.path).toContain(`/voice${locale[0]!.toUpperCase()}/`);
    expect(asked[0]!.body).toMatchObject({ text, language_code: locale });
  });

  it('sends the settings of the academy', async () => {
    answers = [spoken('a')];
    const style: VoiceStyle = {
      voiceId: 'other',
      model: 'eleven_v3',
      speed: 0.9,
      stability: 0,
      similarity: 0.6,
      style: 0.2,
    };
    await tts.synthesize('a', 'uz', style);
    expect(asked[0]!.path).toContain('/other/');
    expect(asked[0]!.body).toMatchObject({
      model_id: 'eleven_v3',
      voice_settings: { speed: 0.9, stability: 0, similarity_boost: 0.6, style: 0.2 },
    });
    expect(tts.idFor(style)).toBe('elevenlabs:eleven_v3');
  });

  it.each([
    [401, 'invalid_api_key', 'auth', 1],
    [401, 'quota_exceeded', 'quota', 1],
    [402, 'insufficient_credits', 'quota', 1],
    [404, 'voice_not_found', 'not-found', 1],
    [429, 'rate_limit_exceeded', 'rate-limited', 3],
    [500, 'internal_error', 'unavailable', 3],
    [503, 'service_unavailable', 'unavailable', 3],
  ])('reports %i %s as "%s" after %i attempts', async (status, code, reason, attempts) => {
    answers = [error(status, code)];
    const failure = await tts.synthesize('Maxfiy matn', 'uz').catch((e: unknown) => e as Error);
    expect(failure).toMatchObject({ name: 'ProviderError', reason });
    expect((failure as Error).message).toBe(`elevenlabs tts: HTTP ${status} ${code}`);
    expect(asked).toHaveLength(attempts);
  });

  it('recovers from a moment of too many requests and from a broken connection', async () => {
    answers = [
      error(429, 'concurrent_limit_exceeded', { 'retry-after': '0.2' }),
      (response) => response.destroy(),
      spoken('a'),
    ];
    await expect(tts.synthesize('a', 'uz')).resolves.toMatchObject({ contentType: 'audio/mpeg' });
    expect(asked).toHaveLength(3);
  });

  it('does not let a visitor wait for a service that wants a long pause', async () => {
    answers = [error(429, 'rate_limit_exceeded', { 'retry-after': '60' })];
    await expect(tts.synthesize('a', 'uz')).rejects.toMatchObject({ reason: 'rate-limited' });
    expect(asked).toHaveLength(1);
  });

  it('counts a connection that breaks in the middle of the sound as a failure', async () => {
    answers = [
      (response) => {
        response.writeHead(200, { 'content-length': '1000' }).write('{"audio');
        setTimeout(() => response.destroy(), 20);
      },
    ];
    await expect(tts.synthesize('a', 'uz')).rejects.toMatchObject({ reason: 'unavailable' });
  });

  it('speaks without times when a model does not give them, and remembers that', async () => {
    const plain: Answer = (response) =>
      response.writeHead(200, { 'content-type': 'audio/mpeg' }).end('plain');
    answers = [error(400, 'unsupported_model'), plain];
    await expect(tts.synthesize('a', 'uz')).resolves.toMatchObject({ timing: null });
    await tts.synthesize('b', 'uz');
    expect(asked.map(({ path }) => path.includes('with-timestamps'))).toEqual([true, false, false]);
  });

  it('leaves the language out for a model that refuses to be told', async () => {
    // The real answer of eleven_v3 to "uz", 25 December 2026.
    const refusal = json(400, { detail: { code: 'invalid_parameters', status: 'unsupported_language' } });
    answers = [refusal, spoken('a'), spoken('b'), spoken('c')];
    const style = { model: 'eleven_v3' };
    await expect(tts.synthesize('a', 'uz', style)).resolves.toMatchObject({ timing: { letters: ['a'] } });
    await tts.synthesize('b', 'uz', style);
    await tts.synthesize('c', 'uz');
    expect(asked.map(({ body }) => (body as { language_code?: string }).language_code)).toEqual([
      'uz',
      undefined,
      undefined,
      'uz',
    ]);
  });

  it('refuses empty answers, answers in another shape and texts that are too long', async () => {
    answers = [json(200, { audio_base64: '' })];
    await expect(tts.synthesize('a', 'uz')).rejects.toMatchObject({ reason: 'invalid-output' });
    answers = [json(200, { something: 'else' })];
    await expect(tts.synthesize('a', 'uz')).rejects.toMatchObject({ reason: 'invalid-output' });
    asked = [];
    await expect(tts.synthesize('a'.repeat(5001), 'uz')).rejects.toMatchObject({ reason: 'invalid-request' });
    expect(asked).toHaveLength(0);
  });

  it('plays the sound without times that make no sense', async () => {
    const broken = { ...letters('abc'), character_end_times_seconds: [1] };
    answers = [json(200, { audio_base64: 'YQ==', alignment: broken, normalized_alignment: null })];
    await expect(tts.synthesize('abc', 'uz')).resolves.toMatchObject({ timing: null });
  });

  it('ends the request when nobody listens any more', async () => {
    let closed!: () => void;
    const gone = new Promise<void>((resolve) => (closed = resolve));
    const left = new AbortController();
    answers = [
      (_, request) => {
        request.socket.on('close', closed);
        left.abort();
      },
    ];
    await expect(tts.synthesize('a', 'uz', {}, left.signal)).rejects.toMatchObject({ name: 'AbortError' });
    await gone;
    expect(asked).toHaveLength(1);
  });
});
