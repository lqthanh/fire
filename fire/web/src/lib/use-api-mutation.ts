import { notifications } from '@mantine/notifications';
import { useMutation, type UseMutationOptions } from '@tanstack/react-query';
import { ApiError, isApiError } from '../api/api-error';
import { notifyError } from '../api/query-client';
import { applyFieldErrors, type FieldErrorTarget } from './form-errors';

interface ApiMutationExtras<TData> {
  /** Notification shown on success. */
  success?: string | ((data: TData) => string);
  /** Field errors from the API are shown on this form. */
  form?: FieldErrorTarget;
  /** Called when the item changed since it was loaded (412). */
  onVersionConflict?: () => void;
}

/**
 * `useMutation` for a generated `xxxMutation()` with the app's error
 * handling: field errors land on the form, a version conflict reloads, the
 * rest is a notification; success can raise one too.
 */
export function useApiMutation<TData, TError, TVariables>(
  options: UseMutationOptions<TData, TError, TVariables>,
  { success, form, onVersionConflict }: ApiMutationExtras<TData> = {},
) {
  // The generated options declare `Problem` errors, but the client's error
  // interceptor turns every failure into an `ApiError`.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  const typed = options as unknown as UseMutationOptions<
    TData,
    ApiError,
    TVariables
  >;
  return useMutation<TData, ApiError, TVariables>({
    ...typed,
    meta: { handlesErrors: true },
    onSuccess: (data, ...rest) => {
      if (success) {
        notifications.show({
          color: 'green',
          message: typeof success === 'function' ? success(data) : success,
        });
      }
      return typed.onSuccess?.(data, ...rest);
    },
    onError: (error) => {
      const apiError = isApiError(error) ? error : ApiError.from(error);
      if (apiError.code === 'version_mismatch') {
        notifyError(apiError, 'Changed by someone else');
        onVersionConflict?.();
        return;
      }
      if (form && applyFieldErrors(form, apiError) > 0) {
        notifications.show({
          color: 'red',
          title: 'Please check the form',
          message: 'Some fields are invalid.',
        });
        return;
      }
      notifyError(apiError);
    },
  });
}
