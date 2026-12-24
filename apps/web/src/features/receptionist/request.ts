import { ConsultationRequestSchema, type ConsultationRequest } from '@itla/shared-types';
import type { MessageKey } from '../../i18n/messages';

export interface RequestFields {
  name: string;
  phone: string;
  email: string;
  ageBand: string;
  courseId: string;
  time: string;
  language: string;
  note: string;
  consent: boolean;
}

export type FieldErrors = Partial<Record<'name' | 'phone' | 'email' | 'consent', MessageKey>>;

type Result = { request: ConsultationRequest } | { errors: FieldErrors };

/** Turns the form into a request, or says what is missing. The server checks everything again. */
export function buildRequest(
  fields: RequestFields,
  context: { kind: ConsultationRequest['kind']; consentVersion: string; conversationId: string | null },
): Result {
  const optional = (value: string) => value.trim() || undefined;
  const candidate = {
    kind: context.kind,
    contactName: fields.name,
    phone: optional(fields.phone),
    email: optional(fields.email),
    preferredLocale: fields.language,
    studentAgeBand: optional(fields.ageBand),
    courseId: optional(fields.courseId),
    preferredTime: optional(fields.time),
    note: optional(fields.note),
    conversationId: context.conversationId ?? undefined,
    consent: { accepted: fields.consent, version: context.consentVersion },
  };
  const parsed = ConsultationRequestSchema.safeParse(candidate);
  if (parsed.success) return { request: parsed.data };

  const failed = new Set(parsed.error.issues.map((issue) => issue.path[0]));
  const errors: FieldErrors = {};
  if (failed.has('contactName')) errors.name = 'formNameError';
  if (!candidate.phone && !candidate.email) errors.phone = 'formContactError';
  else if (failed.has('phone')) errors.phone = 'formPhoneError';
  if (failed.has('email')) errors.email = 'formEmailError';
  if (failed.has('consent')) errors.consent = 'formConsentError';
  return { errors };
}
