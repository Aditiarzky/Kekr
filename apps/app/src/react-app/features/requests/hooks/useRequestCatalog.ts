import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createRequestCategory,
  getRequestCoverage,
  listRequestCategories,
  listRequestRegions,
} from "../services/requests.api";

export function useRequestCategories(search = "") {
  return useQuery({
    queryKey: ["requests", "categories", search],
    queryFn: () => listRequestCategories(search),
    staleTime: 5 * 60 * 1000,
  });
}

export function useRequestRegions(parent?: string) {
  return useQuery({
    queryKey: ["requests", "regions", parent ?? "root"],
    queryFn: () => listRequestRegions(parent),
    staleTime: 10 * 60 * 1000,
  });
}

export function useRequestCoverage(categoryId?: number, regionCode?: string) {
  return useQuery({
    queryKey: ["requests", "coverage", categoryId ?? null, regionCode ?? null],
    queryFn: () => getRequestCoverage(categoryId!, regionCode!),
    enabled: Boolean(categoryId && regionCode),
  });
}

export function useCreateRequestCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => createRequestCategory(name),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["requests", "categories"] });
    },
  });
}
