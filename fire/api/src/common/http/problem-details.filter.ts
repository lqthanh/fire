import {
  Catch,
  HttpException,
  HttpStatus,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import {
  defaultProblemCode,
  PROBLEM_CONTENT_TYPE,
  statusTitle,
  type Problem,
} from './problem.js';
import { getRequestId } from './request-id.js';
import { RequestValidationException } from './request-validation.exception.js';

interface ExceptionBody {
  message?: unknown;
  code?: unknown;
}

/** Joins Nest's `message` (a string or a list) into one sentence. */
function messageOf(body: ExceptionBody | string, fallback: string): string {
  if (typeof body === 'string') return body;
  const { message } = body;
  if (Array.isArray(message)) return message.map(String).join('; ');
  return typeof message === 'string' ? message : fallback;
}

/**
 * Answers every error with Problem Details (see `problem.ts`):
 *
 * - `HttpException`s (thrown by services, guards, pipes, body parsing) keep
 *   their status and message; `code` comes from the body or the status.
 * - Anything else is a 500 with a generic message: the real error is logged
 *   with the request id, never sent to the client.
 */
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger('HTTP');

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const problem = this.toProblem(exception, req, res);

    if (problem.status >= 500) {
      this.logger.error(
        `${req.method} ${problem.instance} failed (request ${problem.requestId})`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }
    if (res.headersSent) return;
    res
      .status(problem.status)
      .type(PROBLEM_CONTENT_TYPE)
      .send(JSON.stringify(problem));
  }

  private toProblem(exception: unknown, req: Request, res: Response): Problem {
    const base = {
      type: 'about:blank',
      instance: req.originalUrl.split('?')[0],
      requestId: getRequestId(res),
    };

    if (!(exception instanceof HttpException)) {
      const status = HttpStatus.INTERNAL_SERVER_ERROR;
      return {
        ...base,
        title: statusTitle(status),
        status,
        detail: 'An unexpected error occurred',
        code: defaultProblemCode(status),
      };
    }

    const status = exception.getStatus();
    const body = exception.getResponse() as ExceptionBody | string;
    const code =
      typeof body === 'object' && typeof body.code === 'string'
        ? body.code
        : defaultProblemCode(status);
    let detail = messageOf(body, exception.message);

    if (exception.cause instanceof SyntaxError) {
      detail = 'The request body is not valid JSON';
    } else if (status >= 500) {
      // A 5xx HttpException may still carry internal details.
      detail = 'An unexpected error occurred';
    }

    if (exception instanceof RequestValidationException) {
      return {
        ...base,
        title: statusTitle(status),
        status,
        detail,
        code: 'validation_failed',
        errors: exception.errors,
      };
    }
    return { ...base, title: statusTitle(status), status, detail, code };
  }
}
