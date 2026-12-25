import { ProviderError } from '../ai.types';

/** `fetch` for providers without an SDK: time limit next to the caller's own signal, HTTP errors as ProviderError. */
export async function callProvider(
  name: string,
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  let response: Response;
  try {
    const signals = [AbortSignal.timeout(timeoutMs), ...(init.signal ? [init.signal] : [])];
    response = await fetch(url, { ...init, signal: AbortSignal.any(signals) });
  } catch (error) {
    // The visitor left: that is no failure of the provider.
    if (init.signal?.aborted) throw error;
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
