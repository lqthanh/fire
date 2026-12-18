import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export const REQUEST_ID_HEADER = 'X-Request-Id';
const SAFE_ID = /^[\w.-]{1,128}$/;

/**
 * Express middleware: every response carries `X-Request-Id`, the caller's
 * own when it is well-formed (a proxy's trace id), a new UUID otherwise.
 * Runs before the guards, so 401 and 403 answers carry it too.
 */
export function requestId(req: Request, res: Response, next: NextFunction) {
  const incoming = req.header(REQUEST_ID_HEADER);
  const id = incoming && SAFE_ID.test(incoming) ? incoming : randomUUID();
  res.locals.requestId = id;
  res.setHeader(REQUEST_ID_HEADER, id);
  next();
}

export function getRequestId(res: Response): string {
  return (res.locals.requestId as string | undefined) ?? randomUUID();
}
