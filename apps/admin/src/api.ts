import {
  ApiErrorResponseSchema,
  type ApiErrorCode,
  type Locale,
  type PageMeta,
  type RoomId,
} from '@itla/shared-types';

const configured = import.meta.env.VITE_API_BASE_URL as string | undefined;
const API = (configured || '/api/v1').replace(/\/$/, '');
const BASE = `${API}/admin`;

/** A change of the voice cannot be seen in the text, so after a reload nothing old comes out of the cache of the browser. */
const LOADED = Date.now().toString(36);

/** Sound of one part, as visitors hear it. The text is in the address only so that a changed one is loaded again. */
export const tourSpeechUrl = (roomId: RoomId, part: number, locale: Locale, text: string) =>
  `${API}/tour/${roomId}/speech/${part}?${new URLSearchParams({ locale, v: `${LOADED}-${text.length}-${text.slice(0, 24)}` })}`;
const TIMEOUT_MS = 20_000;

export class ApiError extends Error {
  constructor(
    readonly code: ApiErrorCode | 'NETWORK',
    /** What exactly is wrong, in the words of the API (English); shown as a detail. */
    readonly detail: string,
  ) {
    super(detail);
    this.name = 'ApiError';
  }
}

const TEXT: Partial<Record<ApiError['code'], string>> = {
  NETWORK: "Serverga ulanib bo'lmadi.",
  VALIDATION_FAILED: "Ma'lumotlarda xato bor.",
  UNAUTHENTICATED: "E-pochta yoki parol noto'g'ri, yoki kirish muddati tugagan.",
  FORBIDDEN: "Bu amal uchun ruxsatingiz yo'q.",
  NOT_FOUND: "Yozuv topilmadi, u o'chirilgan bo'lishi mumkin.",
  CONFLICT: "Hozirgi holatda bu amalni bajarib bo'lmaydi.",
  RATE_LIMITED: "Urinishlar juda ko'p. Birozdan keyin qayta urinib ko'ring.",
};

export function errorText(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Kutilmagan xato yuz berdi.';
  const text = TEXT[error.code] ?? 'Serverda xato yuz berdi.';
  return error.detail && error.code !== 'UNAUTHENTICATED' ? `${text} (${error.detail})` : text;
}

/** Called when the session has ended, so that the app can show the login page. */
let onSignedOut = () => {};
export function setSignedOutHandler(handler: () => void): void {
  onSignedOut = handler;
}

export interface Answer<T> {
  data: T;
  meta?: PageMeta;
}

export async function request<T>(method: string, path: string, body?: unknown): Promise<Answer<T>> {
  let response: Response;
  try {
    // The session is an HttpOnly cookie: this code never sees it.
    response = await fetch(BASE + path, {
      method,
      credentials: 'include',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      ...(body !== undefined && {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
    });
  } catch {
    throw new ApiError('NETWORK', '');
  }
  if (response.status === 204) return { data: undefined as T };
  const json: unknown = await response.json().catch(() => null);
  if (response.ok && json) return json as Answer<T>;
  const parsed = ApiErrorResponseSchema.safeParse(json);
  if (!parsed.success) throw new ApiError('NETWORK', '');
  const { code, message, details } = parsed.data.error;
  if (code === 'UNAUTHENTICATED') onSignedOut();
  throw new ApiError(code, details?.map((d) => `${d.path}: ${d.issue}`).join('; ') || message);
}
