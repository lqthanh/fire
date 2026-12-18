import { ApiError } from '../api/api-error';
import { problem } from '../test/fixtures';
import { applyFieldErrors } from './form-errors';
import { oneOf } from './one-of';
import { describeSort, toggleSort } from './sort';

describe('sort helpers', () => {
  it('cycles a column ascending, descending, unsorted', () => {
    expect(toggleSort(undefined, 'name')).toBe('name');
    expect(toggleSort('name', 'name')).toBe('-name');
    expect(toggleSort('-name', 'name')).toBe('');
    expect(toggleSort('-other', 'name')).toBe('name');
    expect(describeSort('-name', 'name')).toBe('desc');
  });
});

describe('oneOf', () => {
  it('narrows a known value and drops the rest', () => {
    expect(oneOf('inbound', ['inbound', 'outbound'])).toBe('inbound');
    expect(oneOf('sideways', ['inbound', 'outbound'])).toBeUndefined();
    expect(oneOf(null, ['inbound'])).toBeUndefined();
  });
});

describe('applyFieldErrors', () => {
  it('puts body field errors on the matching inputs', () => {
    const setFieldError = vi.fn<(path: string, error: string) => void>();
    const form = {
      getValues: () => ({ displayName: '', localPorts: [] }),
      setFieldError,
    };
    const error = ApiError.from(
      problem(400, 'validation_failed', 'Invalid', {
        errors: [
          { location: 'body', field: 'localPorts.1', message: 'Bad port' },
          { location: 'body', field: 'unknown', message: 'x' },
          { location: 'query', field: 'displayName', message: 'x' },
        ],
      }),
    );
    expect(applyFieldErrors(form, error)).toBe(1);
    expect(setFieldError).toHaveBeenCalledWith('localPorts', 'Bad port');
  });

  it('ignores errors that are not from the API', () => {
    const form = {
      getValues: () => ({}),
      setFieldError: vi.fn<(path: string, error: string) => void>(),
    };
    expect(applyFieldErrors(form, new Error('x'))).toBe(0);
  });
});
