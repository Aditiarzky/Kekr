export type RequestPayload = {
  region_code?: string;
  regency_code?: string;
  category_id: number;
};

export type RequestStatus = "queued" | "running" | "done" | "failed";

export type RunnerStatus = "online" | "offline";

export type RequestCategory = {
  id: number;
  slug: string;
  name: string;
  freshness_group: string;
};

export type RequestRegion = {
  code: string;
  name: string;
  level: number;
  parent_code: string | null;
  kind: string | null;
};

export type RequestListQuery = {
  cursor?: string;
  limit?: number;
  status?: RequestStatus;
  region_code?: string;
  category_id?: number;
};

/** @deprecated Use RequestListQuery instead. */
export type RequestsParam = RequestListQuery;

export type ListRequestsUserItem = {
  id: number;
  status: string;
  type: string;
  result_count: number | null;
  error: string | null;
  created_at: number;
  started_at: number | null;
  finished_at: number | null;
  coverage: {
    id: number;
    category_id: number;
    category_slug: string;
    category_name: string;
    region_code: string;
    region_name: string;
    regency_code: string;
  };
};

export type RequestSummaryCategory = {
  id: number;
  slug: string;
  name: string;
  count: number;
};

export type RequestSummary = {
  period: string;
  quota: {
    limit: number | null;
    used: number;
    remaining: number | null;
    unlimited: boolean;
  };
  counts: {
    total: number;
    queued: number;
    running: number;
    done: number;
    failed: number;
  };
  categories: RequestSummaryCategory[];
};

export type ListRequestsUserResponse = {
  data: {
    items: ListRequestsUserItem[];
    next_cursor: string | null;
    has_next_page: boolean;
    summary: RequestSummary;
  };
};
