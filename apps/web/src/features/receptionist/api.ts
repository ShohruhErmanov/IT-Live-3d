import {
  ApiErrorResponseSchema,
  ConsultationReceivedSchema,
  ConversationEventSchema,
  ConversationStartedSchema,
  PublicCourseSchema,
  PublicTourSchema,
  ReceptionistConfigSchema,
  SpeechSchema,
  TranscriptSchema,
  type ApiErrorCode,
  type AssistantTurn,
  type ConsultationRequest,
  type ConversationStarted,
  type Locale,
  type NoticeId,
  type PublicCourse,
  type PublicTour,
  type ReceptionistConfig,
  type RoomId,
  type SendMessageRequest,
} from '@itla/shared-types';
import type { Sound } from './voice/speech-player';

const configured = import.meta.env.VITE_API_BASE_URL as string | undefined;
const BASE = (configured || '/api/v1').replace(/\/$/, '');
const TIMEOUT_MS = 15_000;
/** Longer than the server gives the language model, so that its fallback answer still arrives. */
const ANSWER_TIMEOUT_MS = 60_000;

/** `NETWORK`: no usable answer at all. */
export class ApiError extends Error {
  constructor(readonly code: ApiErrorCode | 'NETWORK') {
    super(code);
    this.name = 'ApiError';
  }
}

async function call(path: string, init: RequestInit & { timeoutMs?: number } = {}): Promise<Response> {
  const { timeoutMs = TIMEOUT_MS, signal, ...rest } = init;
  const timeout = AbortSignal.timeout(timeoutMs);
  let response: Response;
  try {
    // The visitor cookie is HttpOnly: the browser sends it, scripts never see it.
    response = await fetch(BASE + path, {
      ...rest,
      credentials: 'include',
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
  } catch {
    throw new ApiError('NETWORK');
  }
  if (response.ok) return response;
  const error = ApiErrorResponseSchema.safeParse(await response.json().catch(() => null));
  throw new ApiError(error.success ? error.data.error.code : 'NETWORK');
}

const json = (method: string, body: unknown, headers: Record<string, string> = {}): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json', ...headers },
  body: JSON.stringify(body),
});

interface Schema<T> {
  safeParse: (value: unknown) => { success: true; data: T } | { success: false };
}

/** Answers are checked here once more: what does not fit the contract is an error, not something to display. */
async function read<T>(response: Response, schema: Schema<T>): Promise<T> {
  const body = (await response.json().catch(() => null)) as { data?: unknown } | null;
  const parsed = schema.safeParse(body?.data);
  if (!parsed.success) throw new ApiError('NETWORK');
  return parsed.data;
}

/** Asks for the times of the letters together with the sound. */
async function readSound(path: string, locale: Locale, init: RequestInit = {}): Promise<Sound> {
  const response = await call(path, { ...init, headers: { Accept: 'application/json' }, timeoutMs: 25_000 });
  const { audio, timing } = await read(response, SpeechSchema);
  return { audio: Uint8Array.from(atob(audio), (c) => c.charCodeAt(0)).buffer, timing, locale };
}

export async function fetchConfig(): Promise<ReceptionistConfig> {
  return read(await call('/receptionist/config'), ReceptionistConfigSchema);
}

export async function startConversation(locale: Locale): Promise<ConversationStarted> {
  return read(await call('/conversations', json('POST', { locale })), ConversationStartedSchema);
}

export async function setConversationLocale(id: string, locale: Locale): Promise<void> {
  await call(`/conversations/${id}`, json('PATCH', { locale }));
}

export async function sendMessage(
  id: string,
  message: SendMessageRequest,
  signal?: AbortSignal,
): Promise<AssistantTurn> {
  const response = await call(`/conversations/${id}/messages`, {
    ...(signal && { signal }),
    ...json('POST', message, { Accept: 'text/event-stream' }),
    timeoutMs: ANSWER_TIMEOUT_MS,
  });
  try {
    for await (const event of readEvents(response.body!)) {
      if (event.type === 'turn') return event.turn;
      if (event.type === 'error') throw new ApiError(event.error.code);
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
  }
  throw new ApiError('NETWORK');
}

export async function fetchTour(): Promise<PublicTour> {
  return read(await call('/tour'), PublicTourSchema);
}

/** The version makes the address new when a text or the voice has changed, so the browser may keep the sound for a day. */
export function fetchTourSpeech(
  roomId: RoomId,
  part: number,
  locale: Locale,
  version: string,
): Promise<Sound> {
  const query = `locale=${locale}&v=${encodeURIComponent(version)}`;
  return readSound(`/tour/${roomId}/speech/${part}?${query}`, locale);
}

/** One of the fixed sentences for the moment in which something did not work. */
export const fetchNotice = (notice: NoticeId, locale: Locale): Promise<Sound> =>
  readSound(`/receptionist/notices/${notice}/speech?locale=${locale}`, locale);

/** Server-sent events of a POST; `EventSource` can only do GET. */
export async function* readEvents(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      buffer += decoder.decode(value, { stream: true });
      const events = buffer.split('\n\n');
      buffer = events.pop()!;
      for (const event of events) {
        const parsed = ConversationEventSchema.safeParse(JSON.parse(event.replace(/^data: /, '')));
        if (parsed.success) yield parsed.data;
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

export async function transcribe(id: string, wav: Blob): Promise<string> {
  const response = await call(`/conversations/${id}/transcriptions`, {
    method: 'POST',
    headers: { 'Content-Type': 'audio/wav' },
    body: wav,
    timeoutMs: 25_000,
  });
  return (await read(response, TranscriptSchema)).text;
}

export const fetchSpeech = (
  id: string,
  turnId: string,
  locale: Locale,
  signal: AbortSignal,
): Promise<Sound> =>
  readSound(`/conversations/${id}/messages/${turnId}/speech`, locale, { method: 'POST', signal });

export async function fetchCourse(id: string, locale: Locale): Promise<PublicCourse> {
  return read(await call(`/courses/${id}?locale=${locale}`), PublicCourseSchema);
}

export async function fetchCourses(locale: Locale): Promise<PublicCourse[]> {
  return read(await call(`/courses?locale=${locale}`), PublicCourseSchema.array());
}

/** Resolves only when the server has stored the request. The key makes a repeated attempt safe. */
export async function sendRequest(request: ConsultationRequest, key: string): Promise<void> {
  const response = await call('/leads', json('POST', request, { 'Idempotency-Key': key }));
  await read(response, ConsultationReceivedSchema);
}
