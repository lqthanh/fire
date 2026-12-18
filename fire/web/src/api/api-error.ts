import type { FieldError, Problem } from './generated';

/** Codes the API sends in `Problem.code`, plus client-side ones. */
export type ErrorCode =
  | 'validation_failed'
  | 'bad_request'
  | 'unauthorized'
  | 'forbidden'
  | 'not_owner'
  | 'not_found'
  | 'conflict'
  | 'duplicate'
  | 'in_use'
  | 'precondition_failed'
  | 'version_mismatch'
  | 'unprocessable'
  | 'rule_not_found'
  | 'address_scope_any'
  | 'payload_too_large'
  | 'too_many_requests'
  | 'internal_error'
  | 'service_unavailable'
  /** The request never got an answer (offline, DNS, CORS, server down). */
  | 'network_error'
  /** The answer wasn't Problem Details (e.g. a proxy's HTML page). */
  | 'unexpected_response'
  | (string & {});

function isProblem(value: unknown): value is Problem {
  return (
    typeof value === 'object' &&
    value !== null &&
    'status' in value &&
    typeof value.status === 'number' &&
    'code' in value &&
    typeof value.code === 'string'
  );
}

/**
 * The one error type every API call rejects with (see `client.ts`): the
 * Problem Details body when the API answered, a `network_error` when it didn't.
 */
export class ApiError extends Error {
  override readonly name = 'ApiError';
  /** HTTP status; 0 when there was no response. */
  readonly status: number;
  readonly code: ErrorCode;
  readonly requestId: string | null;
  readonly fieldErrors: FieldError[];

  constructor(init: {
    status: number;
    code: ErrorCode;
    detail: string;
    requestId?: string | null;
    fieldErrors?: FieldError[];
    cause?: unknown;
  }) {
    super(init.detail, { cause: init.cause });
    this.status = init.status;
    this.code = init.code;
    this.requestId = init.requestId ?? null;
    this.fieldErrors = init.fieldErrors ?? [];
  }

  static from(error: unknown, response?: Response): ApiError {
    if (error instanceof ApiError) return error;
    if (isProblem(error)) {
      return new ApiError({
        status: error.status,
        code: error.code,
        detail: error.detail,
        requestId: error.requestId,
        fieldErrors: error.errors,
      });
    }
    if (response) {
      return new ApiError({
        status: response.status,
        code: response.status >= 500 ? 'internal_error' : 'unexpected_response',
        detail: `Unexpected response (HTTP ${response.status})`,
        requestId: response.headers.get('X-Request-Id'),
        cause: error,
      });
    }
    return new ApiError({
      status: 0,
      code: 'network_error',
      detail: 'Cannot reach the server',
      cause: error,
    });
  }

  /** Worth retrying: no answer, or a server-side failure. */
  get isTransient(): boolean {
    return this.status === 0 || this.status >= 500 || this.status === 429;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

const FRIENDLY: Partial<Record<ErrorCode, string>> = {
  network_error:
    'Cannot reach the server. Check your connection and try again.',
  unauthorized: 'Your session has expired. Please sign in again.',
  forbidden: 'You do not have permission to do this.',
  version_mismatch:
    'Someone else changed this item in the meantime. Reload it and try again.',
  internal_error: 'Something went wrong on the server. Please try again later.',
  service_unavailable:
    'The service is temporarily unavailable. Please try again later.',
  too_many_requests: 'Too many requests. Please wait a moment and try again.',
};

/**
 * A message fit for the user: the API's own `detail` for errors about the
 * request (400-422), a generic sentence for the rest.
 */
export function errorMessage(error: unknown): string {
  if (!isApiError(error)) {
    return error instanceof Error ? error.message : 'Something went wrong';
  }
  if (error.code === 'validation_failed' && error.fieldErrors.length > 0) {
    return error.fieldErrors
      .map(({ field, message }) => (field ? `${field}: ${message}` : message))
      .join('\n');
  }
  return FRIENDLY[error.code] ?? error.message;
}
