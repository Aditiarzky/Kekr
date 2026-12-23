import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getPlaceDetail, unwatchPlace, watchPlace } from "../services/places.api.js";
import type { PlacesListQuery } from "../types/places.js";

export const placeKeys = {
  all: ["places"] as const,
  lists: () => [...placeKeys.all, "list"] as const,
  list: (query: PlacesListQuery) => [...placeKeys.lists(), query] as const,
  detail: (id: number) => [...placeKeys.all, "detail", id] as const,
};

export function usePlaceDetail(id?: number) {
  return useQuery({
    queryKey: placeKeys.detail(id ?? 0),
    queryFn: () => getPlaceDetail(id!),
    enabled: Boolean(id),
  });
}

export function usePlaceWatch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, watched }: { id: number; watched: boolean }) =>
      watched ? unwatchPlace(id) : watchPlace(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: placeKeys.all });
    },
  });
}
