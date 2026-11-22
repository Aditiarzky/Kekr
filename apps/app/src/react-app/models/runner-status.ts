export type RunnerStatus = "online" | "offline";

export type RunnerStatusRecord = {
  id: string;
  version: string | null;
  status: RunnerStatus;
  last_seen_at: number | null;
};

export type RunnerStatusResponse = {
  server_time: number;
  offline_after_seconds: number;
  runners: RunnerStatusRecord[];
};
