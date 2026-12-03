import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MutationConfig } from "../../../lib/react-query";
import { updateAdminSettings } from "../services/settings.api";
import { getSettingsQueryOptions, settingKeys } from "./settingsQueryOptions";

type UseAdminSettingsOptions = {
  mutationConfig?: MutationConfig<typeof updateAdminSettings>;
};

export function useSettingsList() {
  const query = useQuery(getSettingsQueryOptions());

  return {
    settings: query.data?.data || [],
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}

export function useUpdateSettings({ mutationConfig }: UseAdminSettingsOptions) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: updateAdminSettings,
    onSuccess: (data, variables, onMutateResult, context) => {
      queryClient.invalidateQueries({ queryKey: settingKeys.all });
      mutationConfig?.onSuccess?.(data, variables, onMutateResult, context);
    },
  });
}
