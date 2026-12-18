import {
  ConflictException,
  InternalServerErrorException,
  Logger,
  type ArgumentsHost,
} from '@nestjs/common';
import { ProblemDetailsFilter } from './problem-details.filter.js';
import { problemBody } from './problem.js';
import { RequestValidationException } from './request-validation.exception.js';

function respond(exception: unknown) {
  const res = {
    headersSent: false,
    locals: { requestId: 'req-1' },
    status: vi.fn().mockReturnThis(),
    type: vi.fn().mockReturnThis(),
    send: vi.fn().mockReturnThis(),
  };
  const req = { method: 'POST', originalUrl: '/api/rules?x=1' };
  const host = {
    switchToHttp: () => ({ getRequest: () => req, getResponse: () => res }),
  } as unknown as ArgumentsHost;
  new ProblemDetailsFilter().catch(exception, host);
  return {
    status: res.status.mock.calls[0]?.[0] as number,
    type: res.type.mock.calls[0]?.[0] as string,
    body: JSON.parse(res.send.mock.calls[0]?.[0] as string),
  };
}

describe('ProblemDetailsFilter', () => {
  beforeEach(() => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('keeps the status, message and code of an HttpException', () => {
    const { status, type, body } = respond(
      new ConflictException(problemBody('duplicate', 'Rule already exists')),
    );
    expect(status).toBe(409);
    expect(type).toBe('application/problem+json');
    expect(body).toEqual({
      type: 'about:blank',
      title: 'Conflict',
      status: 409,
      detail: 'Rule already exists',
      instance: '/api/rules',
      code: 'duplicate',
      requestId: 'req-1',
    });
  });

  it('adds field errors for a validation failure', () => {
    const { body } = respond(
      new RequestValidationException(
        [{ path: 'localPorts.0', message: 'Invalid port' }],
        'body',
      ),
    );
    expect(body).toMatchObject({
      status: 400,
      code: 'validation_failed',
      errors: [
        { location: 'body', field: 'localPorts.0', message: 'Invalid port' },
      ],
    });
  });

  it('hides and logs unexpected errors', () => {
    const log = vi.spyOn(Logger.prototype, 'error');
    const { status, body } = respond(
      new Error('connect ECONNREFUSED 10.0.0.5:5432 password=secret'),
    );
    expect(status).toBe(500);
    expect(body).toMatchObject({
      code: 'internal_error',
      detail: 'An unexpected error occurred',
    });
    expect(JSON.stringify(body)).not.toContain('secret');
    expect(log).toHaveBeenCalledWith(
      expect.stringContaining('req-1'),
      expect.stringContaining('ECONNREFUSED'),
    );
  });

  it('hides the message of a 5xx HttpException', () => {
    const { body } = respond(
      new InternalServerErrorException('Query failed: SELECT * FROM rule'),
    );
    expect(body.detail).toBe('An unexpected error occurred');
  });
});
