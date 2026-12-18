import { notifications } from '@mantine/notifications';
import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { errorMessage, isApiError } from './api-error';

declare module '@tanstack/react-query' {
  interface Register {
    queryMeta: {
      /** Don't show a notification when a background refresh fails. */
      silent?: boolean;
    };
    mutationMeta: {
      /** The caller shows the error itself (e.g. on form fields). */
      handlesErrors?: boolean;
    };
  }
}

export function notifyError(error: unknown, title = 'Request failed'): void {
  const requestId = isApiError(error) ? error.requestId : null;
  notifications.show({
    color: 'red',
    title,
    message: requestId
      ? `${errorMessage(error)} (request ${requestId})`
      : errorMessage(error),
    autoClose: 8000,
  });
}

/**
 * Shared React Query setup:
 *
 * - retries only transient failures (no answer, 5xx, 429), never 4xx;
 * - a failed first load is shown by the page (`QueryState`); a failed
 *   background refresh of data already on screen raises a notification;
 * - a failed mutation raises a notification unless it handles its errors.
 */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: (failureCount, error) =>
          failureCount < 2 && (!isApiError(error) || error.isTransient),
        refetchOnWindowFocus: true,
      },
      mutations: { retry: false },
    },
    queryCache: new QueryCache({
      onError: (error, query) => {
        if (query.state.data !== undefined && !query.meta?.silent) {
          notifyError(error, 'Could not refresh data');
        }
      },
    }),
    mutationCache: new MutationCache({
      onError: (error, _variables, _context, mutation) => {
        if (!mutation.meta?.handlesErrors) notifyError(error);
      },
    }),
  });
}
