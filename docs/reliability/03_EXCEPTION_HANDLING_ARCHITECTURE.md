# 03 — Exception Handling Architecture

> How errors are produced, logged, and rendered after this pass. macOS-style glass
> design and the existing API contracts are preserved.

## Backend

### Layers

```
request
  → request_context_middleware   (outermost: request id, access log, catch-all)
  → csrf_middleware              (403 CSRF_FAILED envelope, logged)
  → ExceptionMiddleware          (HTTPException, RequestValidationError,
                                  IntegrityError, OperationalError, SQLAlchemyError,
                                  FileNotFoundError, PermissionError)
  → router → dependency (get_current_user) → handler → get_db (commit/rollback)
```

- **Request id**: `X-Request-ID` (client-supplied or generated), stored on `request.state`,
  echoed in the response header and in every error payload.
- **Access log** (INFO): `METHOD path status duration_ms [request-id]`.
- **Catch-all**: any non-HTTPS exception that escapes the router is caught by the outer
  middleware, logged once with a traceback (ERROR), and converted to
  `500 {"error": {"code": "INTERNAL_ERROR", "message": "An unexpected error occurred. Reference: <id>"}}`.
  No traceback, SQL, or exception text reaches the client.

### Response format

Every error keeps the legacy `detail` field (the current frontend contract) and adds:

```json
{
  "detail": "Trade not found",
  "error": {
    "code": "RESOURCE_NOT_FOUND",
    "message": "Trade not found",
    "request_id": "0f3a2b...",
    "details": null
  }
}
```

Codes: `BAD_REQUEST`, `UNAUTHORIZED`, `FORBIDDEN`, `RESOURCE_NOT_FOUND`,
`METHOD_NOT_ALLOWED`, `CONFLICT`, `PAYLOAD_TOO_LARGE`, `VALIDATION_ERROR`, `RATE_LIMITED`,
`CSRF_FAILED`, `INTERNAL_ERROR`, `BAD_GATEWAY`, `SERVICE_UNAVAILABLE`.

`422` responses put field errors in `error.details: [{field, message, type}]`.

### Handler table

| Exception | Status | Response |
|---|---|---|
| `StarletteHTTPException` | as raised | envelope, legacy detail preserved |
| `RequestValidationError` | 422 | `VALIDATION_ERROR` + field details |
| `IntegrityError` | 409 | `CONFLICT`; constraint name logged (no values) |
| `OperationalError` | 503 | `SERVICE_UNAVAILABLE` |
| other `SQLAlchemyError` | 500 | `INTERNAL_ERROR`; full detail only at DEBUG |
| `FileNotFoundError` | 404 | `RESOURCE_NOT_FOUND` |
| `PermissionError` | 500 | `INTERNAL_ERROR` (filesystem failure is a server fault; 403 would mislabel it as client authorization) |
| anything else | 500 | catch-all middleware |

### Logging policy

Logged: request id, method, path, status, duration, unexpected exceptions (traceback),
DB failures (type + safe summary), auth failures (client IP only), file failures.
Never logged: passwords, session/CSRF tokens, DB passwords, secret env values, private
keys, full request bodies, submitted login ids. SQL statement/parameters appear only at
DEBUG level (development).

### Database transactions

`get_db` commits on success and rolls back on any exception, then closes the session.
`pool_pre_ping=True` recovers from dropped connections. Handlers never continue using a
session after an error.

## Frontend

### Layers

```
main.tsx
└─ ErrorBoundary (app, fullScreen)      catches render errors globally
   └─ ThemeProvider → App
      └─ Layout
         └─ ErrorBoundary (page)        a broken page keeps the nav usable
            └─ page component
               └─ useQuery / useMutation → axios (lib/api.ts)
```

- **ErrorBoundary** (`components/ErrorBoundary.tsx`): fallback screen with the error
  message, "Try again" (remounts the subtree with a new key - no infinite loop), and a
  dashboard link. Logs `console.error` with scope + component stack (no user data).
- **Query errors**: `QueryError` (`components/ui.tsx`) shows the normalized message,
  request id (when present) and a Retry button. Used wherever a query can fail
  (Dashboard ×5, Trades list, TradeDetail, Calendar month, TradeForm edit-load).
- **Loading vs error vs empty** are distinct everywhere: shimmer skeletons for loading,
  `QueryError` for failure, `EmptyState`/`EmptyChart` only for genuinely empty data.
- **Mutations**: failures render inline alerts with the server message; buttons disable
  while pending; mutations are not retried automatically.

### Axios normalization (`lib/api.ts`)

| Status | Code | User-facing behaviour |
|---|---|---|
| 400 | `BAD_REQUEST` | server message |
| 401 | `UNAUTHORIZED` | dispatches `tj:unauthorized` → auth context clears → guard redirects to login (single guard, no redirect loop). Auth endpoints keep their own error (login form). |
| 403 | `FORBIDDEN` / `CSRF_FAILED` | CSRF failures get "Security check failed - refresh the page" |
| 404 | `RESOURCE_NOT_FOUND` | detail page shows "Trade not found" |
| 409 | `CONFLICT` | server message |
| 413 | `PAYLOAD_TOO_LARGE` | "The file is too large." |
| 422 | `VALIDATION_ERROR` | `fieldErrors` map + message |
| 429 | `RATE_LIMITED` | "Too many attempts - wait a moment" |
| 5xx | `INTERNAL_ERROR`/... | friendly service error + request id |
| network | `NETWORK_ERROR` | "Cannot reach the server" |
| timeout | `TIMEOUT` | "The server took too long to respond" |

Internal server exceptions are never shown: only the backend's generic message.

## Accessibility/design notes

Error surfaces use existing tokens (`border-red-500/25`, `var(--label)`), keep the
glass/theme system intact, and render in both light and dark themes with `role="alert"`
for screen readers.
