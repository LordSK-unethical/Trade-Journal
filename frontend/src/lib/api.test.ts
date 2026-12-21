import { AxiosError, AxiosHeaders, type AxiosResponse } from "axios";
import { describe, expect, it } from "vitest";
import { normalizeError } from "./api";

function axiosErrorWith(status: number, data: any, headers: Record<string, string> = {}) {
  const response = {
    status,
    statusText: "ERR",
    data,
    headers: { ...headers },
    config: { headers: new AxiosHeaders() },
  } as unknown as AxiosResponse;
  return new AxiosError("Request failed", "ERR_BAD_RESPONSE", {} as any, {}, response);
}

describe("normalizeError", () => {
  it("extracts the structured backend error envelope", () => {
    const err = axiosErrorWith(404, {
      detail: "Trade not found",
      error: { code: "RESOURCE_NOT_FOUND", message: "Trade not found", request_id: "abc123", details: null },
    });
    const out = normalizeError(err);
    expect(out.status).toBe(404);
    expect(out.code).toBe("RESOURCE_NOT_FOUND");
    expect(out.message).toBe("Trade not found");
    expect(out.requestId).toBe("abc123");
  });

  it("maps 401 to a semantic code and the server message", () => {
    const out = normalizeError(axiosErrorWith(401, { detail: "Not authenticated" }));
    expect(out.code).toBe("UNAUTHORIZED");
    expect(out.message).toBe("Not authenticated");
  });

  it("distinguishes a CSRF 403 from a plain 403", () => {
    const csrf = normalizeError(axiosErrorWith(403, { detail: "CSRF validation failed" }));
    expect(csrf.code).toBe("CSRF_FAILED");
    const plain = normalizeError(axiosErrorWith(403, { detail: "Admin required" }));
    expect(plain.code).toBe("FORBIDDEN");
    expect(plain.code).not.toBe("CSRF_FAILED");
  });

  it("extracts 422 field errors from the structured envelope", () => {
    const out = normalizeError(
      axiosErrorWith(422, {
        detail: [],
        error: {
          code: "VALIDATION_ERROR",
          message: "One or more fields are invalid.",
          request_id: "r1",
          details: [{ field: "pnl", message: "Decimal input should have no more than 4 decimal places", type: "decimal_places" }],
        },
      })
    );
    expect(out.fieldErrors.pnl).toMatch(/decimal places/);
  });

  it("extracts 422 field errors from the legacy FastAPI detail list", () => {
    const out = normalizeError(
      axiosErrorWith(422, { detail: [{ loc: ["body", "symbol"], msg: "String should have at least 1 character", type: "string_too_short" }] })
    );
    expect(out.fieldErrors.symbol).toBeTruthy();
  });

  it("explains rate limiting", () => {
    const out = normalizeError(axiosErrorWith(429, { detail: "Too many login attempts" }));
    expect(out.code).toBe("RATE_LIMITED");
    expect(out.message).toMatch(/too many/i);
  });

  it("handles 5xx as a service error with request id", () => {
    const out = normalizeError(
      axiosErrorWith(503, { error: { code: "SERVICE_UNAVAILABLE", message: "The database is temporarily unavailable.", request_id: "rid9" } })
    );
    expect(out.status).toBe(503);
    expect(out.requestId).toBe("rid9");
  });

  it("distinguishes unreachable server from application errors", () => {
    const err = new AxiosError("Network Error", "ERR_NETWORK");
    const out = normalizeError(err);
    expect(out.status).toBeNull();
    expect(out.code).toBe("NETWORK_ERROR");
    expect(out.message).toMatch(/cannot reach the server/i);
  });

  it("reports timeouts explicitly", () => {
    const err = new AxiosError("timeout of 60000ms exceeded", "ECONNABORTED");
    const out = normalizeError(err);
    expect(out.code).toBe("TIMEOUT");
    expect(out.message).toMatch(/too long to respond/i);
  });

  it("never throws on unknown values", () => {
    expect(normalizeError(null).code).toBe("UNKNOWN");
    expect(normalizeError("weird").code).toBe("UNKNOWN");
  });
});
