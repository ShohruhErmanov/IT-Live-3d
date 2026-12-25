import { randomUUID } from 'node:crypto';
import {
  Catch,
  HttpException,
  HttpStatus,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import type { ApiErrorCode, ApiErrorResponse } from '@itla/shared-types';
import type { ErrorLogService } from '../admin/error-log.service';
import { isDatabaseUnavailable } from './database-errors';

const STATUS_TO_CODE: Record<number, ApiErrorCode> = {
  [HttpStatus.BAD_REQUEST]: 'VALIDATION_FAILED',
  [HttpStatus.UNAUTHORIZED]: 'UNAUTHENTICATED',
  [HttpStatus.FORBIDDEN]: 'FORBIDDEN',
  [HttpStatus.NOT_FOUND]: 'NOT_FOUND',
  [HttpStatus.CONFLICT]: 'CONFLICT',
  [HttpStatus.PAYLOAD_TOO_LARGE]: 'PAYLOAD_TOO_LARGE',
  [HttpStatus.TOO_MANY_REQUESTS]: 'RATE_LIMITED',
  [HttpStatus.BAD_GATEWAY]: 'UPSTREAM_UNAVAILABLE',
  [HttpStatus.SERVICE_UNAVAILABLE]: 'UPSTREAM_UNAVAILABLE',
};

const logger = new Logger('AllExceptionsFilter');

interface MinimalResponse {
  headersSent?: boolean;
  status(code: number): { json(body: unknown): void };
}

function statusOf(exception: unknown): number {
  if (exception instanceof HttpException) return exception.getStatus();
  if (isDatabaseUnavailable(exception)) return HttpStatus.SERVICE_UNAVAILABLE;
  // Errors of the body parser (too large, malformed JSON) carry the HTTP status themselves.
  const status = (exception as { status?: unknown } | null)?.status;
  return typeof status === 'number' && status >= 400 && status < 500
    ? status
    : HttpStatus.INTERNAL_SERVER_ERROR;
}

function detailsOf(exception: unknown): ApiErrorResponse['error']['details'] {
  if (!(exception instanceof HttpException)) return undefined;
  const response = exception.getResponse();
  return typeof response === 'object'
    ? (response as { details?: ApiErrorResponse['error']['details'] }).details
    : undefined;
}

/** The public form of an error. Details of internal errors stay in the server log, next to the request id. */
export function toErrorBody(
  exception: unknown,
  errors: ErrorLogService,
): { status: number; body: ApiErrorResponse } {
  const status = statusOf(exception);
  const requestId = randomUUID();
  if (status >= 500) {
    logger.error(`[${requestId}] ${exception instanceof Error ? exception.stack : String(exception)}`);
  }
  if (status === 500) errors.recordInternal(exception, requestId);
  const details = detailsOf(exception);
  const message =
    status === 503
      ? 'Service temporarily unavailable'
      : status >= 500
        ? 'Internal server error'
        : exception instanceof Error
          ? exception.message
          : 'Error';
  const code = STATUS_TO_CODE[status] ?? (status < 500 ? 'VALIDATION_FAILED' : 'INTERNAL_ERROR');
  return { status, body: { error: { code, message, requestId, ...(details && { details }) } } };
}

/** Converts every exception into the uniform error envelope (docs/API_CONTRACT.md §2). */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  constructor(private readonly errors: ErrorLogService) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<MinimalResponse>();
    const { status, body } = toErrorBody(exception, this.errors);
    if (!response.headersSent) response.status(status).json(body);
  }
}
