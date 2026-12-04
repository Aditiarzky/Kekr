import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import {
  reviewUser,
  updateAdminUserRole,
} from "../services/users.api";
import {
  getUsersInfiniteQueryOptions,
  userKeys,
} from "./usersQueryOptions";
import type { UsersFilter } from "./usersQueryOptions";
import type {
  AdminReviewPayload,
  AdminUserRolePayload,
} from "../types/users";
import type { MutationConfig } from "@/lib/react-query";

type UseAdminReviewOptions = {
  mutationConfig?: MutationConfig<typeof reviewUser>;
};

type UseAdminUserRoleOptions = {
  mutationConfig?: MutationConfig<typeof updateAdminUserRole>;
};

export type UsersListParams = {
  status?: UsersFilter;
  limit?: number;
};

function normalizeUsersParams(params?: UsersListParams) {
  return {
    status: params?.status ?? "all",
    limit: params?.limit ? Math.min(Math.max(params.limit, 1), 50) : 10,
  };
}

export function useUsersList(rawParams?: UsersListParams) {
  const params = normalizeUsersParams(rawParams);
  const query = useInfiniteQuery(getUsersInfiniteQueryOptions(params));

  return {
    users: query.data?.pages.flatMap((page) => page.data.items) ?? [],
    hasNextPage: query.hasNextPage,
    fetchNextPage: query.fetchNextPage,
    isLoading: query.isLoading,
    isFetchingNextPage: query.isFetchingNextPage,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}

export function useAdminReviewUser({ mutationConfig }: UseAdminReviewOptions) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: reviewUser,
    onSuccess: (data, variables, onMutateResult, context) => {
      queryClient.invalidateQueries({ queryKey: userKeys.all });
      mutationConfig?.onSuccess?.(data, variables, onMutateResult, context);
    },
  });
}

export function useChangeAdminUserRole({
  mutationConfig,
}: UseAdminUserRoleOptions) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: updateAdminUserRole,
    onSuccess: (data, variables, onMutateResult, context) => {
      queryClient.invalidateQueries({ queryKey: userKeys.all });
      mutationConfig?.onSuccess?.(data, variables, onMutateResult, context);
    },
  });
}

export type { AdminReviewPayload, AdminUserRolePayload };
