export type RequestPayload = {
  region_code?: string;
  regency_code?: string;
  category_id: number;
};

export type RequestsParam = {
  cursor?: string;
  limit?: number;
};
