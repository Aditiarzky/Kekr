type QueryParams = Record<string, string | number | boolean | null | undefined>;

interface ApiRequestOptions extends Omit<RequestInit, "body"> {
  params?: QueryParams;
  body?: unknown;
}

export class ApiError extends Error {
  status: number;
  data?: unknown;

  constructor(message: string, status: number, data?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

export async function apiFetch<T>(
  endpoint: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const { params, body, headers, ...restOptions } = options;

  // 1. Susun query string otomatis jika ada params
  let url = endpoint;
  if (params) {
    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") {
        searchParams.set(key, String(value));
      }
    });
    const queryString = searchParams.toString();
    if (queryString) {
      url += (url.includes("?") ? "&" : "?") + queryString;
    }
  }

  // 2. Siapkan headers default
  const defaultHeaders: HeadersInit = {
    Accept: "application/json",
  };

  if (body !== undefined) {
    defaultHeaders["Content-Type"] = "application/json";
  }

  // 3. Eksekusi fetch dengan konfigurasi standar sesi kamu
  const response = await fetch(url, {
    credentials: "same-origin",
    cache: "no-store",
    ...restOptions,
    headers: {
      ...defaultHeaders,
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  // 4. Parse response JSON secara aman
  const responseData = await response.json().catch(() => null);

  if (!response.ok) {
    // Ambil pesan error dari backend jika ada, atau pakai fallback
    const errorData = responseData as {
      message?: string;
      error?: string;
    } | null;
    const errorMessage =
      errorData?.message ||
      errorData?.error ||
      `Request gagal dengan status ${response.status}`;
    throw new ApiError(errorMessage, response.status, responseData);
  }

  return responseData as T;
}

// Helper ringkas per HTTP Method
export const api = {
  get: <T>(
    endpoint: string,
    params?: QueryParams,
    options?: Omit<ApiRequestOptions, "params" | "body">,
  ) => apiFetch<T>(endpoint, { ...options, method: "GET", params }),

  post: <T>(
    endpoint: string,
    body?: unknown,
    options?: Omit<ApiRequestOptions, "body">,
  ) => apiFetch<T>(endpoint, { ...options, method: "POST", body }),

  put: <T>(
    endpoint: string,
    body?: unknown,
    options?: Omit<ApiRequestOptions, "body">,
  ) => apiFetch<T>(endpoint, { ...options, method: "PUT", body }),

  patch: <T>(
    endpoint: string,
    body?: unknown,
    options?: Omit<ApiRequestOptions, "body">,
  ) => apiFetch<T>(endpoint, { ...options, method: "PATCH", body }),

  delete: <T>(endpoint: string, options?: Omit<ApiRequestOptions, "body">) =>
    apiFetch<T>(endpoint, { ...options, method: "DELETE" }),
};

export type PaginatedApiResponse<T> = {
  data: {
    items: T[];
    next_cursor: string | null;
    has_next_page: boolean;
  };
};
