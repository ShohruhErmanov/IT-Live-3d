import { z } from 'zod';

/** Machine-readable error codes. Clients branch on `code`, never on `message`. */
export const API_ERROR_CODES = [
  'VALIDATION_FAILED',
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'RATE_LIMITED',
  'PAYLOAD_TOO_LARGE',
  'UPSTREAM_UNAVAILABLE',
  'INTERNAL_ERROR',
] as const;
export const ApiErrorCodeSchema = z.enum(API_ERROR_CODES);
export type ApiErrorCode = z.infer<typeof ApiErrorCodeSchema>;

/** Uniform error envelope for every non-2xx response (docs/API_CONTRACT.md §2). */
export const ApiErrorResponseSchema = z.object({
  error: z.object({
    code: ApiErrorCodeSchema,
    message: z.string(),
    requestId: z.string(),
    details: z
      .array(
        z.object({
          path: z.string(),
          issue: z.string(),
        }),
      )
      .optional(),
  }),
});
export type ApiErrorResponse = z.infer<typeof ApiErrorResponseSchema>;

/** Cursor pagination envelope for list endpoints. */
export const PageMetaSchema = z.object({
  nextCursor: z.string().nullable(),
  limit: z.number().int().positive().max(100),
});
export type PageMeta = z.infer<typeof PageMetaSchema>;

export const HealthResponseSchema = z.object({
  status: z.literal('ok'),
  service: z.literal('itla-api'),
  version: z.string(),
  time: z.iso.datetime(),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;
