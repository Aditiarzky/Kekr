import { queryOptions } from "@tanstack/react-query";
import { listRequestsUser } from "../services/requests.api";

export const settingKeys = {
  all: ["settings"] as const,
  lists: () => [...settingKeys.all, "list"] as const,
  details: () => [...settingKeys.all, "detail"] as const,
  detail: (id: number) => [...settingKeys.details(), id] as const,
};

export const getSettingsQueryOptions = () => {
  return queryOptions({
    queryKey: settingKeys.lists(),
    queryFn: () => listRequestsUser(),
    staleTime: 5 * 60 * 1000, // 5 menit
  });
};
