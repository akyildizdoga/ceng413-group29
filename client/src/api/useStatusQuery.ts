import { useQuery, type UseQueryOptions, type UseQueryResult } from '@tanstack/react-query';
import { STATUS_POLL_INTERVAL_MS } from '@ripple/shared';

export function statusRefetchInterval(): number | false {
  return document.visibilityState === 'visible' ? STATUS_POLL_INTERVAL_MS : false;
}

export function useStatusQuery<TData>(
  options: UseQueryOptions<TData, Error, TData, readonly unknown[]>,
): UseQueryResult<TData, Error> {
  return useQuery({
    ...options,
    refetchInterval: statusRefetchInterval,
    refetchIntervalInBackground: false,
  });
}
