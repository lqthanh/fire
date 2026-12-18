import { ApiError } from './api-error';
import { createQueryClient } from './query-client';
import { problem } from '../test/fixtures';

describe('query client retry policy', () => {
  const retry = createQueryClient().getDefaultOptions().queries?.retry as (
    count: number,
    error: unknown,
  ) => boolean;

  it('retries transient failures twice', () => {
    const offline = ApiError.from(new TypeError('Failed to fetch'));
    expect(retry(0, offline)).toBe(true);
    expect(retry(1, offline)).toBe(true);
    expect(retry(2, offline)).toBe(false);
  });

  it('never retries client errors', () => {
    expect(retry(0, ApiError.from(problem(404, 'not_found', 'x')))).toBe(false);
    expect(retry(0, ApiError.from(problem(403, 'forbidden', 'x')))).toBe(false);
  });
});
