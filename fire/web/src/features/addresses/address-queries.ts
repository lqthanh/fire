import type { QueryClient } from '@tanstack/react-query';

/** Every cached list or detail of rule addresses, whatever its filters. */
export function invalidateAddresses(queryClient: QueryClient) {
  return queryClient.invalidateQueries({
    predicate: ({ queryKey: [key] }) => {
      const id =
        typeof key === 'object' && key !== null && '_id' in key
          ? key._id
          : null;
      return id === 'listRuleAddresses' || id === 'getRuleAddress';
    },
  });
}
