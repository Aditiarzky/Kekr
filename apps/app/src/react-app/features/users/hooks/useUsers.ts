import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { reviewUser } from "../services/users.api";
import { getUsersQueryOptions, userKeys } from "./usersQueryOptions";
import { MutationConfig } from "@/lib/react-query";

type UseAdminReviewOptions = {
  mutationConfig?: MutationConfig<typeof reviewUser>;
};

export type UsersListParams = {
  status?: "pending" | "approved" | "rejected" | "suspended";
  cursor?: string | null;
  limit?: number;
};

// Fungsi helper internal untuk menormalkan params sebelum masuk queryKey & API
function normalizeUsersParams(params?: UsersListParams) {
  return {
    status: params?.status ?? "pending", // default ke pending jika kosong
    cursor: params?.cursor?.trim() || undefined, // ubah "" atau null jadi undefined agar tidak masuk URL
    limit: params?.limit ? Math.min(Math.max(params.limit, 1), 100) : 10, // default ke 10, min 1, max 100
  };
}

export function useUsersList(rawParams?: UsersListParams) {
  const params = normalizeUsersParams(rawParams);
  const query = useQuery(getUsersQueryOptions(params));

  return {
    users: query.data?.data.items || [],
    nextCursor: query.data?.data.nextCursor || null,
    hasNextPage: query.data?.data.hasNextPage || false,
    isLoading: query.isLoading,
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
