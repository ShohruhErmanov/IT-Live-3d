import Anthropic from '@anthropic-ai/sdk';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MODEL_ANSWER_JSON_SCHEMA } from '../conversations/ai-prompt';
import { loadEnv } from '../config/env';
import { createAdapters } from './create-adapters';
import { AnthropicLlm } from './providers/anthropic';
import { AzureSpeechToText, AzureTextToSpeech } from './providers/azure-speech';
import { VoyageEmbedding } from './providers/voyage';

afterEach(() => vi.unstubAllGlobals());

const request = { system: 'rules', history: [], prompt: 'hello', schema: MODEL_ANSWER_JSON_SCHEMA };
const usage = {
  input_tokens: 10,
  output_tokens: 5,
  cache_read_input_tokens: 7,
  cache_creation_input_tokens: 3,
};

/** The real SDK with a replaced network, so that request body, headers and error classes are the real ones. */
function anthropic(status: number, body: unknown) {
  const sent: { url: string; headers: Headers; body: Record<string, unknown> }[] = [];
  const client = new Anthropic({
    apiKey: 'test-key',
    maxRetries: 0,
    fetch: (url, init) => {
      sent.push({
        url: url instanceof Request ? url.url : url.toString(),
        headers: new Headers(init?.headers),
        body: JSON.parse(init?.body as string) as Record<string, unknown>,
      });
      return Promise.resolve(
        new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }),
      );
    },
  });
  return { llm: new AnthropicLlm(undefined, undefined, client), sent };
}
const message = (stop_reason: string, text: string) => ({
  id: 'msg',
  type: 'message',
  role: 'assistant',
  model: 'claude-opus-5-6',
  content: [{ type: 'text', text }],
  stop_reason,
  stop_sequence: null,
  usage,
});

describe('Anthropic adapter', () => {
  it('sends a structured request and reads the answer', async () => {
    const { llm, sent } = anthropic(200, message('end_turn', '{"answer":"hi"}'));
    await expect(llm.generate(request)).resolves.toEqual({
      output: { answer: 'hi' },
      usage: { inputTokens: 13, outputTokens: 5, cachedTokens: 7 },
    });
    expect(sent[0]!.body).toMatchObject({
      model: 'claude-opus-5-6',
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema' } },
    });
    expect(sent[0]!.headers.get('anthropic-beta')).toContain('server-side-fallback-2026-07-01');
  });

  it.each([
    [200, message('refusal', ''), 'refused'],
    [200, message('max_tokens', '{"answer":"h'), 'invalid-output'],
    [200, message('end_turn', 'no json'), 'invalid-output'],
    [401, { type: 'error', error: { type: 'authentication_error', message: 'x' } }, 'auth'],
    [429, { type: 'error', error: { type: 'rate_limit_error', message: 'x' } }, 'rate-limited'],
    [529, { type: 'error', error: { type: 'overloaded_error', message: 'x' } }, 'unavailable'],
  ])('reports status %i as a provider error', async (status, body, reason) => {
    await expect(anthropic(status, body).llm.generate(request)).rejects.toMatchObject({
      name: 'ProviderError',
      reason,
    });
  });

  it('uses a schema the structured output of the provider accepts', () => {
    const text = JSON.stringify(MODEL_ANSWER_JSON_SCHEMA);
    expect(text).not.toMatch(/"nullable"|"\$schema"|"minLength"|"maximum"/);
    expect(MODEL_ANSWER_JSON_SCHEMA).toMatchObject({ type: 'object', additionalProperties: false });
  });
});

function stubFetch(status: number, body: string | Uint8Array<ArrayBuffer>, type = 'application/json') {
  const fetch = vi.fn((_url: string, _init: RequestInit) =>
    Promise.resolve(new Response(body, { status, headers: { 'content-type': type } })),
  );
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

describe('Azure Speech adapter', () => {
  it('recognises in the language of the conversation', async () => {
    const fetch = stubFetch(200, JSON.stringify({ RecognitionStatus: 'Success', DisplayText: 'Salom.' }));
    await expect(new AzureSpeechToText('westeurope', 'k').transcribe(Buffer.alloc(4), 'uz')).resolves.toBe(
      'Salom.',
    );
    expect(fetch.mock.calls[0]![0]).toMatch(/^https:\/\/westeurope\.stt\..*language=uz-UZ$/);
  });

  it('treats silence as an empty text and a failure as an error', async () => {
    stubFetch(200, JSON.stringify({ RecognitionStatus: 'InitialSilenceTimeout' }));
    await expect(new AzureSpeechToText('r', 'k').transcribe(Buffer.alloc(4), 'uz')).resolves.toBe('');
    stubFetch(403, '');
    await expect(new AzureSpeechToText('r', 'k').transcribe(Buffer.alloc(4), 'uz')).rejects.toMatchObject({
      reason: 'auth',
    });
  });

  it('escapes the text, so that it cannot add markup', async () => {
    const fetch = stubFetch(200, new Uint8Array([1, 2]), 'audio/mpeg');
    await new AzureTextToSpeech('r', 'k').synthesize('a < b & "c"</voice>', 'uz');
    const body = fetch.mock.calls[0]![1].body as string;
    expect(body).toContain('a &lt; b &amp; &quot;c&quot;&lt;/voice&gt;');
    expect(body).toContain('uz-UZ-MadinaNeural');
  });
});

describe('Voyage adapter', () => {
  it('returns vectors in the order of the texts', async () => {
    const vector = (n: number) => Array.from({ length: 1024 }, () => n);
    stubFetch(
      200,
      JSON.stringify({
        data: [
          { index: 1, embedding: vector(2) },
          { index: 0, embedding: vector(1) },
        ],
        usage: { total_tokens: 9 },
      }),
    );
    const { vectors, tokens } = await new VoyageEmbedding('k').embed(['a', 'b'], 'document');
    expect(vectors.map((v) => v[0])).toEqual([1, 2]);
    expect(tokens).toBe(9);
  });
});

describe('adapter choice', () => {
  it('starts without any provider', () => {
    expect(createAdapters(loadEnv({}))).toEqual({
      llm: null,
      embedding: null,
      speechToText: null,
      textToSpeech: null,
    });
  });

  it('refuses a speech provider without its key and a region that is not a region', () => {
    expect(() => loadEnv({ AI_STT_PROVIDER: 'azure' })).toThrow(/AI_STT_API_KEY/);
    expect(() =>
      loadEnv({ AI_STT_PROVIDER: 'azure', AI_STT_API_KEY: 'k', AI_STT_REGION: 'evil.example/' }),
    ).toThrow(/AI_STT_REGION/);
  });
});
