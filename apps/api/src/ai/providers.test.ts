import Anthropic from '@anthropic-ai/sdk';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MODEL_ANSWER_JSON_SCHEMA } from '../conversations/ai-prompt';
import { loadEnv } from '../config/env';
import { createAdapters, providerChoice } from './create-adapters';
import { AnthropicLlm } from './providers/anthropic';
import { AzureSpeechToText, AzureTextToSpeech } from './providers/azure-speech';
import { ElevenLabsSpeechToText, ElevenLabsTextToSpeech, speaksUzbek } from './providers/elevenlabs';
import { OpenAiLlm } from './providers/openai';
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

const completion = (finish_reason: string, message: object) =>
  JSON.stringify({
    choices: [{ finish_reason, message }],
    usage: { prompt_tokens: 20, completion_tokens: 5, prompt_tokens_details: { cached_tokens: 8 } },
  });

describe('OpenAI adapter', () => {
  it('sends a strict schema, keeps nothing at the provider and reads the answer', async () => {
    const fetch = stubFetch(200, completion('stop', { content: '{"answer":"hi"}' }));
    const history = [
      { role: 'visitor' as const, text: 'a' },
      { role: 'assistant' as const, text: 'b' },
    ];
    await expect(new OpenAiLlm('some-model', 'k').generate({ ...request, history })).resolves.toEqual({
      output: { answer: 'hi' },
      usage: { inputTokens: 12, outputTokens: 5, cachedTokens: 8 },
    });
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe('https://api.openai.com/v1/chat/completions');
    expect(new Headers(init.headers).get('authorization')).toBe('Bearer k');
    const body = JSON.parse(init.body as string) as { messages: { role: string }[] };
    expect(body).toMatchObject({
      model: 'some-model',
      store: false,
      response_format: { type: 'json_schema', json_schema: { strict: true } },
    });
    expect(body.messages.map((m) => m.role)).toEqual(['system', 'user', 'assistant', 'user']);
  });

  it('works with another server of the same interface, without a key', async () => {
    const fetch = stubFetch(200, completion('stop', { content: '{}' }));
    await new OpenAiLlm('m', undefined, 'http://localhost:11434/v1/').generate(request);
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe('http://localhost:11434/v1/chat/completions');
    expect(new Headers(init.headers).has('authorization')).toBe(false);
  });

  it.each([
    [200, completion('stop', { content: null, refusal: 'no' }), 'refused'],
    [200, completion('content_filter', { content: '' }), 'refused'],
    [200, completion('length', { content: '{"a' }), 'invalid-output'],
    [200, completion('stop', { content: 'no json' }), 'invalid-output'],
    [200, '{}', 'invalid-output'],
    [401, '{}', 'auth'],
    [429, '{}', 'rate-limited'],
    [500, '{}', 'unavailable'],
  ])('reports status %i as a provider error', async (status, body, reason) => {
    stubFetch(status, body);
    await expect(new OpenAiLlm('m', 'k').generate(request)).rejects.toMatchObject({
      name: 'ProviderError',
      reason,
    });
  });

  it('does not call it a failure when the visitor leaves', async () => {
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) => {
      init.signal!.throwIfAborted();
      return Promise.reject(new Error('unexpected'));
    });
    const signal = AbortSignal.abort();
    await expect(new OpenAiLlm('m', 'k').generate({ ...request, signal })).rejects.toMatchObject({
      name: 'AbortError',
    });
  });
});

describe('ElevenLabs adapter', () => {
  it('sends voice settings only where they differ from the standard', async () => {
    const tts = new ElevenLabsTextToSpeech('k', { uz: 'voiceU', ru: 'voiceR', en: 'voiceE' });
    const fetch = stubFetch(200, new Uint8Array([1]), 'audio/mpeg');
    await tts.synthesize('Salom', 'uz', { voiceId: '', speed: 1 });
    await tts.synthesize('Salom', 'uz', { voiceId: 'other', speed: 0.9, stability: 0 });
    const [first, second] = fetch.mock.calls as [string, { body: string }][];
    expect(first![0]).toContain('/voiceU?');
    expect(JSON.parse(first![1].body)).not.toHaveProperty('voice_settings');
    expect(second![0]).toContain('/other?');
    expect(JSON.parse(second![1].body)).toMatchObject({ voice_settings: { speed: 0.9, stability: 0 } });
  });

  it('works with the three short names of the environment', () => {
    const three = { ELEVENLABS_API_KEY: 'k', ELEVENLABS_VOICE_ID: 'v1', ELEVENLABS_MODEL_ID: 'eleven_v3' };
    const { textToSpeech, speechToText } = createAdapters(loadEnv(three));
    expect(textToSpeech?.id).toBe('elevenlabs:eleven_v3');
    expect(textToSpeech?.voiceFor('uz')).toBe('v1');
    // Recordings of visitors are sent to nobody who was not chosen for that.
    expect(speechToText).toBeNull();
    expect(providerChoice(loadEnv({ ELEVENLABS_API_KEY: 'k' }), 'text-to-speech').missing).toContain(
      'AI_TTS_VOICE_UZ',
    );
    const azure = loadEnv({ ...three, AI_TTS_PROVIDER: 'azure', AI_TTS_REGION: 'r', AI_TTS_API_KEY: 'a' });
    expect(createAdapters(azure).textToSpeech?.id).toBe('azure:neural');
    expect(speaksUzbek('eleven_v4_turbo')).toBe(true);
    expect(speaksUzbek('eleven_multilingual_v2')).toBe(false);
  });

  it('recognises in the language of the conversation', async () => {
    const fetch = stubFetch(200, JSON.stringify({ text: ' Salom. ' }));
    await expect(new ElevenLabsSpeechToText('k').transcribe(Buffer.alloc(4), 'uz')).resolves.toBe('Salom.');
    const form = fetch.mock.calls[0]![1].body as FormData;
    expect(form.get('language_code')).toBe('uz');
    expect(form.get('model_id')).toBe('scribe_v3');
    expect(form.get('file')).toBeInstanceOf(Blob);
  });

  it('speaks with the voice of the language and reports empty audio', async () => {
    const tts = new ElevenLabsTextToSpeech('k', { uz: 'voiceU', ru: 'voiceR', en: 'voiceE' });
    const fetch = stubFetch(200, new Uint8Array([1, 2]), 'audio/mpeg');
    await expect(tts.synthesize('Привет', 'ru')).resolves.toMatchObject({ contentType: 'audio/mpeg' });
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toContain('/text-to-speech/voiceR?');
    expect(JSON.parse(init.body as string)).toEqual({
      text: 'Привет',
      model_id: 'eleven_v4_turbo',
      language_code: 'ru',
    });
    stubFetch(200, '');
    await expect(tts.synthesize('Привет', 'ru')).rejects.toMatchObject({ reason: 'invalid-output' });
  });
});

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

  it('switches an incomplete provider off and names what is missing', () => {
    const env = loadEnv({
      AI_LLM_PROVIDER: 'openai',
      AI_STT_PROVIDER: 'azure',
      AI_STT_API_KEY: 'secret-value',
      AI_TTS_PROVIDER: 'elevenlabs',
    });
    expect(createAdapters(env)).toMatchObject({ llm: null, speechToText: null, textToSpeech: null });
    expect(providerChoice(env, 'llm')).toEqual({
      selected: 'openai',
      missing: ['AI_LLM_MODEL', 'AI_LLM_API_KEY'],
    });
    expect(providerChoice(env, 'speech-to-text').missing).toEqual(['AI_STT_REGION']);
    expect(providerChoice(env, 'text-to-speech').missing).toContain('AI_TTS_VOICE_UZ');
    expect(providerChoice(env, 'embedding')).toEqual({ selected: null, missing: [] });
  });

  it('builds the adapters the environment names', () => {
    const speech = { API_KEY: 'k', VOICE_UZ: 'a', VOICE_RU: 'b', VOICE_EN: 'c' };
    const adapters = createAdapters(
      loadEnv({
        AI_LLM_PROVIDER: 'openai',
        AI_LLM_MODEL: 'local',
        AI_LLM_BASE_URL: 'http://localhost:11434/v1',
        AI_STT_PROVIDER: 'elevenlabs',
        AI_STT_API_KEY: 'k',
        AI_TTS_PROVIDER: 'elevenlabs',
        ...Object.fromEntries(Object.entries(speech).map(([name, value]) => [`AI_TTS_${name}`, value])),
      }),
    );
    expect(adapters.llm?.id).toBe('openai:local');
    expect(adapters.speechToText?.id).toBe('elevenlabs:scribe_v3');
    expect(adapters.textToSpeech?.id).toBe('elevenlabs:eleven_v4_turbo');
  });

  it('refuses values that could change an address', () => {
    expect(() => loadEnv({ AI_TTS_VOICE_UZ: '../../voices' })).toThrow(/AI_TTS_VOICE_UZ/);
    expect(() => loadEnv({ AI_LLM_BASE_URL: 'file:///etc/passwd' })).toThrow(/AI_LLM_BASE_URL/);
    expect(() =>
      loadEnv({ AI_STT_PROVIDER: 'azure', AI_STT_API_KEY: 'k', AI_STT_REGION: 'evil.example/' }),
    ).toThrow(/AI_STT_REGION/);
  });
});
