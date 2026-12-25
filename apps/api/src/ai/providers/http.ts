import { setTimeout as wait } from 'node:timers/promises';
import { ProviderError, type ProviderFailure } from '../ai.types';

export interface CallLimits {
  /** For everything together, second attempts included. */
  timeoutMs: number;
  /** How often a failure that may pass by itself is tried again. */
  retries?: number;
}

/** Pause before the second, third, … attempt. */
const PAUSE_MS = 400;
/** A service that wants a longer pause than this is not waited for: a visitor is listening. */
const MAX_PAUSE_MS = 3000;

/**
 * `fetch` for providers without an SDK: time limit next to the caller's own signal, HTTP errors as ProviderError, and further
 * attempts with growing pauses after 429, 5xx and a broken connection.
 */
export async function callProvider(
  name: string,
  url: string,
  init: RequestInit,
  { timeoutMs, retries = 0 }: CallLimits,
): Promise<Response> {
  const deadline = Date.now() + timeoutMs;
  for (let attempt = 0; ; attempt += 1) {
    const { response, failure, pauseMs } = await attemptCall(name, url, init, deadline - Date.now());
    if (response) return response;
    // Random, so that visitors who were refused together do not come back together.
    const pause = pauseMs ?? PAUSE_MS * 3 ** attempt * (0.75 + Math.random() / 2);
    const again =
      pauseMs !== undefined || failure.reason === 'rate-limited' || failure.reason === 'unavailable';
    if (!again || attempt >= retries || pause > MAX_PAUSE_MS || Date.now() + pause >= deadline) throw failure;
    await wait(pause, undefined, { signal: init.signal ?? undefined });
  }
}

type Attempt =
  | { response: Response; failure?: undefined; pauseMs?: undefined }
  | { response?: undefined; failure: ProviderError; pauseMs?: number };

async function attemptCall(name: string, url: string, init: RequestInit, ms: number): Promise<Attempt> {
  let response: Response;
  let body: ArrayBuffer;
  try {
    const signals = [AbortSignal.timeout(Math.max(1, ms)), ...(init.signal ? [init.signal] : [])];
    response = await fetch(url, { ...init, signal: AbortSignal.any(signals) });
    // Read here, so that a connection that breaks in the middle counts as a failure like any other.
    body = await response.arrayBuffer();
  } catch (error) {
    // The visitor left: that is no failure of the provider.
    if (init.signal?.aborted) throw error;
    const timeout = error instanceof Error && error.name === 'TimeoutError';
    return {
      failure: new ProviderError(
        timeout ? 'timeout' : 'unavailable',
        `${name}: ${timeout ? 'no answer in time' : 'not reachable'}`,
      ),
    };
  }
  if (response.ok) return { response: new Response(body, response) };
  const { status } = response;
  const code = errorCode(body);
  const after = Number(response.headers.get('retry-after'));
  return {
    failure: new ProviderError(reasonOf(status, code), `${name}: HTTP ${status}${code && ` ${code}`}`, code),
    ...(status === 429 && after > 0 && { pauseMs: after * 1000 }),
  };
}

function reasonOf(status: number, code: string): ProviderFailure {
  // Older accounts of ElevenLabs answer 401 "quota_exceeded" when the credits are used up.
  if (status === 402 || /quota|credit/.test(code)) return 'quota';
  if (status === 401 || status === 403) return 'auth';
  if (status === 404) return 'not-found';
  if (status === 429) return 'rate-limited';
  if (status === 400 || status === 413 || status === 422) return 'invalid-request';
  return 'unavailable';
}

/** The short codes of an error, e.g. "voice_not_found"; ElevenLabs sends a general and a precise one. The message is never read: it could repeat what was sent. */
function errorCode(body: ArrayBuffer): string {
  let detail: { code?: unknown; status?: unknown } | null | undefined;
  try {
    detail = (JSON.parse(Buffer.from(body).toString()) as { detail?: typeof detail } | null)?.detail;
  } catch {
    return '';
  }
  const codes = [detail?.code, detail?.status].filter(
    (code) => typeof code === 'string' && /^[a-z0-9_]{1,60}$/.test(code),
  );
  return [...new Set(codes)].join(' ');
}
