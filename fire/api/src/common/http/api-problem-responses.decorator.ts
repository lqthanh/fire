import { applyDecorators } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';
import { problemSchema } from './problem.js';

const DESCRIPTIONS: Record<number, string> = {
  400: 'Invalid request: `errors` lists each invalid field.',
  401: 'Missing or invalid access token.',
  403: 'The caller is not allowed to do this.',
  404: 'Not found.',
  409: 'Conflicts with existing data.',
  412: 'The resource changed since the given `If-Match` version.',
  422: 'Valid request that the current data does not allow.',
  500: 'Unexpected server error.',
};

/** Documents error responses as `Problem` (Problem Details). */
export function ApiProblemResponses(
  ...statuses: (keyof typeof DESCRIPTIONS)[]
): MethodDecorator & ClassDecorator {
  return applyDecorators(
    ...statuses.map((status) =>
      ApiResponse({
        status,
        description: DESCRIPTIONS[status],
        standardSchema: problemSchema,
      }),
    ),
  );
}
