import { queryOptions } from "@tanstack/react-query";
import { fetchUsers } from "../services/users.api";

export const userKeys = {
  all: ["users"] as const,
  lists: () => [...userKeys.all, "list"] as const,
  list: (params: Record<string, unknown>) =>
    [...userKeys.lists(), params] as const,
  details: () => [...userKeys.all, "detail"] as const,
  detail: (id: number) => [...userKeys.details(), id] as const,
};

export const getUsersQueryOptions = (params?: Record<string, unknown>) => {
  return queryOptions({
    queryKey: userKeys.list(params || {}),
    queryFn: () => fetchUsers(params),
    staleTime: 5 * 60 * 1000, // 5 menit
  });
};
