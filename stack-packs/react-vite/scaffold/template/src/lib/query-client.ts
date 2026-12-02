import { QueryClient } from '@tanstack/react-query';

/** One place for data-fetching defaults. Server state always goes through TanStack Query. */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false },
    },
  });
}
