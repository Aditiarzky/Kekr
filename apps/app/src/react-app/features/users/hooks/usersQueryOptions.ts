import { infiniteQueryOptions } from "@tanstack/react-query";
import { fetchUsers } from "../services/users.api";

export type UsersFilter =
  | "all"
  | "pending"
  | "approved"
  | "rejected"
  | "suspended";

export const userKeys = {
  all: ["users"] as const,
  lists: () => [...userKeys.all, "list"] as const,
  list: (params: Record<string, unknown>) =>
    [...userKeys.lists(), params] as const,
  details: () => [...userKeys.all, "detail"] as const,
  detail: (id: number) => [...userKeys.details(), id] as const,
};

export function getUsersInfiniteQueryOptions(params: {
  status: UsersFilter;
  limit: number;
}) {
  return infiniteQueryOptions({
    queryKey: userKeys.list(params),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      fetchUsers({
        status: params.status === "all" ? undefined : params.status,
        cursor: pageParam,
        limit: params.limit,
      }),
    getNextPageParam: (lastPage) =>
      lastPage.data.hasNextPage
        ? (lastPage.data.nextCursor ?? undefined)
        : undefined,
    staleTime: 5 * 60 * 1000,
  });
}
