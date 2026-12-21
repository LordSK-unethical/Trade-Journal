# 03 — Application Compatibility Plan

> What must change in the application for `https://13.50.99.13` so that **no HTTP API call
> remains**. Inspected against the current source; **no code change has been made yet**.
> Every proposed diff is small and testable locally before deploying.

## Target

All clients use `https://13.50.99.13`:
- Electron desktop app (default origin).
- Web frontend during development (`VITE_API_PROXY`) and any hosted build.
- Backend `CORS_ORIGINS`.

## 1. Electron default API origin

`frontend/electron/main.cjs:7`
```diff
-const API_ORIGIN = process.env.TJ_API_URL || "http://13.50.99.13";
+const API_ORIGIN = process.env.TJ_API_URL || "https://13.50.99.13";
```

## 2. Electron local proxy must speak HTTPS upstream (functional bug today)

`frontend/electron/server.cjs` uses `node:http` and `apiBase.port || 80`:
```js
const upstream = http.request({ host: apiBase.hostname, port: apiBase.port || 80, ... })
```
Against an HTTPS origin this would speak plaintext to port 443 and fail. Proposed change:

```js
const http = require("node:http");
const https = require("node:https");

const isTls = apiBase.protocol === "https:";
const transport = isTls ? https : http;
const upstream = transport.request(
  {
    host: apiBase.hostname,
    port: apiBase.port || (isTls ? 443 : 80),
    path: req.url,
    method: req.method,
    headers,
  },
  ...
);
```
- Node validates the certificate against the system trust store and the **IP SAN** (the
  certificate is issued for `13.50.99.13`, so `host: "13.50.99.13"` matches).
- Cookies remain on `127.0.0.1:45123` (the local origin) - unchanged session persistence.
- No Host-header rewrite needed (`$host` = 13.50.99.13 is accepted by nginx `server_name _`).

## 3. Vite dev proxy

`frontend/vite.config.ts` already reads `VITE_API_PROXY`; only the documented value changes:

```powershell
$env:VITE_API_PROXY="https://13.50.99.13"; npm.cmd run dev
```
Optional hardening: add `changeOrigin: true` and `secure: true` explicitly in the proxy object
(`"/api": { target: apiTarget, changeOrigin: true }`) - works for both http and https targets.

## 4. Backend CORS origins

The server env file (`/etc/trade-journal/trade-journal.env`) currently has
`CORS_ORIGINS=["http://13.50.99.13"]`. Proposed (owner applies, production env change):
`CORS_ORIGINS=["https://13.50.99.13"]`.
Note: the Electron renderer never calls the API cross-origin (local proxy = same origin), and
the dev server proxies server-side, so CORS is not strictly needed for either - keep it correct anyway.

## 5. Secure session cookies

Already correct: `Secure` is set when `APP_ENV=production` (`backend/app/routers/auth.py`).
Over HTTPS the browser will accept and return them normally - this is precisely what unblocks
**browser login** (today, over plain HTTP to a non-localhost origin, `Secure` cookies are
commonly rejected). No code change required.

## 6. CSRF

Unchanged: double-submit cookie. The JS-readable `tj_csrf` cookie is same-site; the axios
interceptor copies it into `X-CSRF-Token`. Works identically over HTTPS. No change.

## 7. Electron persistent sessions

- Login cookie is stored for origin `http://127.0.0.1:45123` by Electron's cookie jar.
- **Compatibility note**: after upgrading, the cookie origin is unchanged (`127.0.0.1:45123`),
  so existing installs stay logged in - the upstream switch is server-side inside the proxy.
- Users must re-login if the local port was busy at start (random fallback port) or after
  clearing app data; the fixed port keeps it stable otherwise.

## 8. Rebuild and redistribution

Code changes require:
```powershell
cd "D:\Trade Journal\frontend"
npm.cmd test; npm.cmd run build; npm.cmd run lint
npm.cmd run electron:dist        # release\Trade Journal Setup 1.0.0.exe
```
Existing installations keep working over HTTP until the server redirects (they will then
follow the 301 for GETs, but POSTs to a redirected origin are not replayed by browsers/proxies -
so **upgrade the desktop app before or together with the server redirect**). Recommended order:
publish the new Electron build first, then flip nginx.

## No HTTP left behind (checklist)

| Location | After change |
|---|---|
| `electron/main.cjs` default | `https://13.50.99.13` |
| `electron/server.cjs` upstream | HTTPS transport, port 443 |
| Dev proxy command in README/docs | `https://13.50.99.13` |
| nginx config | HTTP only for ACME + redirect |
| `CORS_ORIGINS` | `["https://13.50.99.13"]` |
| Session cookies | `Secure` over HTTPS |
| Trade Journal frontend `api.ts` | relative `/api/v1` (unchanged) |

## Local verification before deployment

- `npm test` (existing suites cover the proxy server's static/SPA paths; add a case for an
  https upstream if desired using a self-signed cert fixture).
- Manual: run the Electron app with `TJ_API_URL=https://13.50.99.13` once the server has a
  certificate; verify login, session persistence across restarts, and a screenshot paste.
