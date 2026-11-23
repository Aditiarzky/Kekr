import { useQuery } from "@tanstack/react-query";
import { fetchRunnerStatus } from "../services/runner-status.api.js";

export function useRunnerStatus() {
  return useQuery({
    queryKey: ["runner-status"],
    queryFn: fetchRunnerStatus,
    refetchInterval: 30_000,
    retry: 1,
  });
}
