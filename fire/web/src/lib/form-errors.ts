import { isApiError } from '../api/api-error';

/**
 * Puts the API's per-field validation errors (`Problem.errors` for the body)
 * on the matching form fields. Returns how many it placed; errors about a
 * field the form doesn't have are left to the caller.
 */
/** The part of a Mantine form `applyFieldErrors` needs. */
export interface FieldErrorTarget {
  getValues(): object;
  setFieldError(path: string, error: string): void;
}

export function applyFieldErrors(
  form: FieldErrorTarget,
  error: unknown,
): number {
  if (!isApiError(error)) return 0;
  const values = form.getValues();
  let placed = 0;
  for (const { location, field, message } of error.fieldErrors) {
    if (location !== 'body' || !field) continue;
    // `localPorts.0` -> the `localPorts` input shows it.
    const [root] = field.split('.');
    if (root && root in values) {
      form.setFieldError(root, message);
      placed += 1;
    }
  }
  return placed;
}
