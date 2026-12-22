import { MutationConfig } from "@/lib/react-query";
import { createRequest } from "../services/requests.api";
import { getRequestsQueryOptions, requestKeys } from "./requestQueryOptions";
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { RequestListQuery } from "../types/requests";

type UseRequestsOptions = {
  mutationConfig?: MutationConfig<typeof createRequest>;
};

export function useRequestLists(params: RequestListQuery = {}) {
  const query = useInfiniteQuery(getRequestsQueryOptions(params));
  const summary = query.data?.pages[0]?.summary;

  return {
    requests: query.data?.pages.flatMap((page) => page.items) || [],
    summary,
    categories: summary?.categories ?? [],
    hasNextPage: query.data?.pages.some((page) => page.hasNextPage),
    fetchNextPage: query.fetchNextPage,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}

export function useCreateRequest({ mutationConfig }: UseRequestsOptions = {}) {
  const queryClient = useQueryClient();

  const { onSuccess, ...restConfig } = mutationConfig || {};

  return useMutation({
    onSuccess: (...args) => {
      queryClient.invalidateQueries({
        queryKey: requestKeys.all,
      });
      onSuccess?.(...args);
    },
    ...restConfig,
    mutationFn: createRequest,
  });
}
