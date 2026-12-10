import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  addMonitoredRegion,
  deleteMonitoredRegion,
  fetchMonitoredRegions,
  setDefaultMonitoredRegion,
} from "../services/regions.api.js";

const key = ["me", "monitored-regions"] as const;

export function useMonitoredRegions() {
  const client = useQueryClient();
  const query = useQuery({ queryKey: key, queryFn: fetchMonitoredRegions, retry: false });
  const invalidate = () => client.invalidateQueries({ queryKey: key });
  const add = useMutation({ mutationFn: addMonitoredRegion, onSuccess: invalidate });
  const setDefault = useMutation({ mutationFn: setDefaultMonitoredRegion, onSuccess: invalidate });
  const remove = useMutation({ mutationFn: deleteMonitoredRegion, onSuccess: invalidate });

  return { query, add, setDefault, remove, max: 15 };
}
