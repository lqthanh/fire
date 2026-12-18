import { HttpStatus } from '@nestjs/common';
import { STATUS_CODES } from 'node:http';
import { z } from 'zod';

/** Where a request value that failed validation came from. */
export const ERROR_LOCATIONS = ['body', 'query', 'path', 'header'] as const;
export type ErrorLocation = (typeof ERROR_LOCATIONS)[number];

export const fieldErrorSchema = z
  .object({
    location: z.enum(ERROR_LOCATIONS),
    /** Dot path inside that value, e.g. `localPorts.0`; empty for the whole value. */
    field: z.string(),
    message: z.string(),
  })
  .meta({ id: 'FieldError' });
export type FieldError = z.infer<typeof fieldErrorSchema>;

/**
 * Every error response: RFC 9457 Problem Details
 * (`Content-Type: application/problem+json`), plus `code` (stable,
 * machine-readable), `requestId` (also in the `X-Request-Id` header) and,
 * for invalid requests, `errors`.
 */
export const problemSchema = z
  .object({
    type: z.string().meta({ description: '`about:blank`: see `code`' }),
    title: z.string().meta({ description: 'HTTP status text' }),
    status: z.int(),
    detail: z.string().meta({ description: 'Readable explanation' }),
    instance: z.string().meta({ description: 'Request path' }),
    code: z.string().meta({
      description:
        'Stable error code: validation_failed, bad_request, unauthorized, forbidden, not_found, conflict, version_mismatch, unprocessable, payload_too_large, internal_error, ...',
    }),
    requestId: z.string(),
    errors: z.array(fieldErrorSchema).optional(),
  })
  .meta({ id: 'Problem' });
export type Problem = z.infer<typeof problemSchema>;

export const PROBLEM_CONTENT_TYPE = 'application/problem+json';

/** Default `code` of a status, when the thrower set none. */
const STATUS_CODE_NAMES: Partial<Record<number, string>> = {
  [HttpStatus.BAD_REQUEST]: 'bad_request',
  [HttpStatus.UNAUTHORIZED]: 'unauthorized',
  [HttpStatus.FORBIDDEN]: 'forbidden',
  [HttpStatus.NOT_FOUND]: 'not_found',
  [HttpStatus.METHOD_NOT_ALLOWED]: 'method_not_allowed',
  [HttpStatus.NOT_ACCEPTABLE]: 'not_acceptable',
  [HttpStatus.CONFLICT]: 'conflict',
  [HttpStatus.PRECONDITION_FAILED]: 'precondition_failed',
  [HttpStatus.PAYLOAD_TOO_LARGE]: 'payload_too_large',
  [HttpStatus.UNSUPPORTED_MEDIA_TYPE]: 'unsupported_media_type',
  [HttpStatus.UNPROCESSABLE_ENTITY]: 'unprocessable',
  [HttpStatus.TOO_MANY_REQUESTS]: 'too_many_requests',
  [HttpStatus.SERVICE_UNAVAILABLE]: 'service_unavailable',
};

export function defaultProblemCode(status: number): string {
  return (
    STATUS_CODE_NAMES[status] ??
    (status >= 500 ? 'internal_error' : 'http_error')
  );
}

export function statusTitle(status: number): string {
  return STATUS_CODES[status] ?? 'Error';
}

/**
 * The body to pass to a Nest exception to set the problem's `code`:
 * `throw new ConflictException(problemBody('duplicate', 'Rule already exists'))`.
 */
export function problemBody(code: string, detail: string) {
  return { code, message: detail };
}
