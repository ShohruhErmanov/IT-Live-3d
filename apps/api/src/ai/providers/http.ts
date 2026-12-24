import { ProviderError } from '../ai.types';

/** `fetch` for providers without an SDK: time limit, and HTTP errors as ProviderError. */
export async function callProvider(
  name: string,
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  } catch (error) {
    const timeout = error instanceof Error && error.name === 'TimeoutError';
    throw new ProviderError(
      timeout ? 'timeout' : 'unavailable',
      `${name}: ${timeout ? 'no answer in time' : 'not reachable'}`,
    );
  }
  if (response.ok) return response;
  await response.body?.cancel();
  const { status } = response;
  const reason = status === 401 || status === 403 ? 'auth' : status === 429 ? 'rate-limited' : 'unavailable';
  throw new ProviderError(reason, `${name}: HTTP ${status}`);
}
