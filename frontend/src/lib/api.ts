import axios from "axios";

/**
 * Normalized API error shape used across the app.
 * `message` is always safe to show to the user; `requestId` helps correlate
 * with backend logs without exposing internals.
 */
export type ApiError = {
  status: number | null;
  code: string;
  message: string;
  requestId: string | null;
  fieldErrors: Record<string, string>;
};

const api = axios.create({
  baseURL: "/api/v1",
  withCredentials: true,
  timeout: 60_000,
});

function getCsrf(): string {
  const m = document.cookie.match(/(?:^|; )tj_csrf=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : "";
}

api.interceptors.request.use((config) => {
  if (config.method && !["get", "head", "options"].includes(config.method.toLowerCase())) {
    config.headers = config.headers || {};
    (config.headers as any)["X-CSRF-Token"] = getCsrf();
  }
  return config;
});

const STATUS_CODES: Record<number, string> = {
  400: "BAD_REQUEST",
  401: "UNAUTHORIZED",
  403: "FORBIDDEN",
  404: "RESOURCE_NOT_FOUND",
  409: "CONFLICT",
  413: "PAYLOAD_TOO_LARGE",
  422: "VALIDATION_ERROR",
  429: "RATE_LIMITED",
  500: "INTERNAL_ERROR",
  502: "BAD_GATEWAY",
  503: "SERVICE_UNAVAILABLE",
};

const STATUS_MESSAGES: Record<number, string> = {
  400: "The request was invalid.",
  401: "Your session has expired. Please sign in again.",
  403: "You don't have permission to do that.",
  404: "The requested item was not found.",
  409: "That conflicts with existing data.",
  413: "The file is too large.",
  422: "Some fields are invalid.",
  429: "Too many attempts - wait a moment and try again.",
  500: "The server hit an unexpected error.",
  502: "The server is not reachable right now.",
  503: "The service is temporarily unavailable.",
};

export function normalizeError(err: unknown): ApiError {
  if (axios.isAxiosError(err)) {
    const status = err.response?.status ?? null;
    const data: any = err.response?.data;
    const server = data?.error;
    const detail = typeof data?.detail === "string" ? data.detail : "";
    let code: string = server?.code ?? (status ? STATUS_CODES[status] ?? `HTTP_${status}` : "NETWORK_ERROR");
    // Priority: structured message > legacy detail > status explanation.
    let message: string = server?.message ?? detail ?? (status ? STATUS_MESSAGES[status] ?? "Request failed." : "");

    if (!status) {
      code = err.code === "ECONNABORTED" ? "TIMEOUT" : "NETWORK_ERROR";
      message =
        err.code === "ECONNABORTED"
          ? "The server took too long to respond. Try again."
          : "Cannot reach the server - check your connection.";
    }
    if (status === 403 && detail.toLowerCase().includes("csrf")) {
      code = "CSRF_FAILED";
      message = "Security check failed - refresh the page and try again.";
    }

    const fieldErrors: Record<string, string> = {};
    if (Array.isArray(server?.details)) {
      for (const d of server.details) {
        if (d?.field) fieldErrors[d.field] = d.message ?? "Invalid value";
      }
    } else if (status === 422 && Array.isArray(data?.detail)) {
      for (const d of data.detail) {
        const field = (d.loc ?? []).filter((p: any) => !["body", "query", "path"].includes(p)).join(".");
        if (field) fieldErrors[field] = d.msg ?? "Invalid value";
      }
    }

    return {
      status,
      code,
      message: message || "Request failed.",
      requestId: server?.request_id ?? err.response?.headers?.["x-request-id"] ?? null,
      fieldErrors,
    };
  }
  if (err instanceof Error) {
    return { status: null, code: "CLIENT_ERROR", message: err.message, requestId: null, fieldErrors: {} };
  }
  return { status: null, code: "UNKNOWN", message: "Something went wrong.", requestId: null, fieldErrors: {} };
}

export function errorMessage(err: unknown): string {
  return normalizeError(err).message;
}

api.interceptors.response.use(
  (r) => r,
  (err) => {
    const status = err?.response?.status;
    const url: string = err?.config?.url ?? "";
    // An expired/invalid session on a data call: let the app drop back to login.
    // Auth calls handle their own 401s (e.g. the login form shows the error).
    if (status === 401 && !url.includes("/auth/")) {
      window.dispatchEvent(new CustomEvent("tj:unauthorized"));
    }
    return Promise.reject(err);
  }
);

export default api;
