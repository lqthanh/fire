import { BadRequestException } from '@nestjs/common';
import type { ErrorLocation, FieldError } from './problem.js';

/** A request value failed its schema; the filter answers it with `errors`. */
export class RequestValidationException extends BadRequestException {
  constructor(
    readonly issues: readonly { path: string; message: string }[],
    public location: ErrorLocation = 'body',
  ) {
    super('The request is invalid: see errors');
  }

  get errors(): FieldError[] {
    return this.issues.map(({ path, message }) => ({
      location: this.location,
      field: path,
      message,
    }));
  }
}
