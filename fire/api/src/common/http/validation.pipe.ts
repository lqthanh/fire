import {
  StandardSchemaValidationPipe,
  type ArgumentMetadata,
} from '@nestjs/common';
import type { ErrorLocation } from './problem.js';
import { RequestValidationException } from './request-validation.exception.js';

const LOCATIONS: Partial<Record<ArgumentMetadata['type'], ErrorLocation>> = {
  body: 'body',
  query: 'query',
  param: 'path',
};

type IssuePath = readonly (PropertyKey | { key: PropertyKey })[] | undefined;

function joinPath(path: IssuePath): string {
  return (path ?? [])
    .map((part) => String(typeof part === 'object' ? part.key : part))
    .join('.');
}

/**
 * `StandardSchemaValidationPipe` whose failures keep each issue's field and
 * where it came from (body, query, path), so clients can show them per field.
 */
export class AppValidationPipe extends StandardSchemaValidationPipe {
  constructor() {
    super({
      exceptionFactory: (issues) =>
        new RequestValidationException(
          issues.map((issue) => ({
            path: joinPath(issue.path),
            message: issue.message,
          })),
        ),
    });
  }

  override async transform<T = unknown>(
    value: T,
    metadata: ArgumentMetadata,
  ): Promise<T> {
    try {
      return await super.transform(value, metadata);
    } catch (error) {
      if (error instanceof RequestValidationException) {
        error.location = LOCATIONS[metadata.type] ?? 'body';
      }
      throw error;
    }
  }
}
