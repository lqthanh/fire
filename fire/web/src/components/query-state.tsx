import { Skeleton, Stack } from '@mantine/core';
import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { ErrorState } from './error-state';

interface QueryStateProps<T> {
  query: UseQueryResult<T, unknown>;
  children: (data: T) => ReactNode;
  /** Shown while the first load runs; skeleton lines by default. */
  loading?: ReactNode;
}

/**
 * The three states of loaded data in one place: loading (skeleton), error
 * (message + retry) and data. Later refreshes keep the data on screen.
 */
export function QueryState<T>({
  query,
  children,
  loading,
}: QueryStateProps<T>) {
  if (query.isPending) {
    return (
      loading ?? (
        <Stack gap="sm" aria-busy="true" aria-label="Loading">
          <Skeleton height={28} />
          <Skeleton height={28} />
          <Skeleton height={28} />
        </Stack>
      )
    );
  }
  if (query.isError) {
    return (
      <ErrorState error={query.error} onRetry={() => void query.refetch()} />
    );
  }
  return children(query.data);
}
