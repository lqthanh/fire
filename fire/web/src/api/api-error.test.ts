import { ApiError, errorMessage, isApiError } from './api-error';
import { problem } from '../test/fixtures';

describe('ApiError.from', () => {
  it('reads Problem Details', () => {
    const error = ApiError.from(
      problem(400, 'validation_failed', 'Invalid', {
        errors: [
          { location: 'body', field: 'localPorts.0', message: 'Bad port' },
        ],
      }),
    );
    expect(error).toMatchObject({
      status: 400,
      code: 'validation_failed',
      message: 'Invalid',
      requestId: 'req-test',
      fieldErrors: [{ field: 'localPorts.0' }],
    });
    expect(isApiError(error)).toBe(true);
  });

  it('marks a missing response as a network error', () => {
    const error = ApiError.from(new TypeError('Failed to fetch'));
    expect(error).toMatchObject({ status: 0, code: 'network_error' });
    expect(error.isTransient).toBe(true);
  });

  it('handles a response that is not Problem Details', () => {
    const response = new Response('<html>Bad gateway</html>', {
      status: 502,
      headers: { 'X-Request-Id': 'abc' },
    });
    const error = ApiError.from('<html>Bad gateway</html>', response);
    expect(error).toMatchObject({
      status: 502,
      code: 'internal_error',
      requestId: 'abc',
    });
  });

  it('only calls server-side failures transient', () => {
    expect(ApiError.from(problem(404, 'not_found', 'x')).isTransient).toBe(
      false,
    );
    expect(
      ApiError.from(problem(503, 'service_unavailable', 'x')).isTransient,
    ).toBe(true);
    expect(
      ApiError.from(problem(429, 'too_many_requests', 'x')).isTransient,
    ).toBe(true);
  });
});

describe('errorMessage', () => {
  it('lists field errors', () => {
    const error = ApiError.from(
      problem(400, 'validation_failed', 'Invalid', {
        errors: [
          { location: 'body', field: 'displayName', message: 'Required' },
          { location: 'path', field: '', message: 'Invalid UUID' },
        ],
      }),
    );
    expect(errorMessage(error)).toBe('displayName: Required\nInvalid UUID');
  });

  it("uses the API's detail for request errors and a generic text otherwise", () => {
    expect(
      errorMessage(
        ApiError.from(problem(409, 'duplicate', 'Rule already exists')),
      ),
    ).toBe('Rule already exists');
    expect(
      errorMessage(
        ApiError.from(problem(500, 'internal_error', 'stack trace')),
      ),
    ).toMatch(/went wrong on the server/);
    expect(
      errorMessage(ApiError.from(problem(412, 'version_mismatch', 'x'))),
    ).toMatch(/changed this item/);
  });
});
