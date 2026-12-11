import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { listRequestsUser } from "../services/requests.api";
import { RequestListQuery } from "../types/requests";

export const requestKeys = {
  all: ["requests"] as const,
  lists: (params: RequestListQuery = {}) =>
    [...requestKeys.all, "list", params] as const,
  details: () => [...requestKeys.all, "detail"] as const,
  detail: (id: number) => [...requestKeys.details(), id] as const,
};

export const getRequestsQueryOptions = (params: RequestListQuery) => {
  return infiniteQueryOptions({
    queryKey: requestKeys.lists(params),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      listRequestsUser({
        ...params,
        cursor: pageParam,
      }),
    getNextPageParam: (lastPage) =>
      lastPage.hasNextPage ? (lastPage.nextCursor ?? undefined) : undefined,
    staleTime: 5 * 60 * 1000, // 5 menit
  });
};
