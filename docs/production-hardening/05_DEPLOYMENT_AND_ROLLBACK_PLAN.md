# 05 — Deployment & Rollback Plan

> Ordered, low-risk rollout for IP-based HTTPS. **Nothing has been executed.**
> Each stage is independently reversible and the application keeps running throughout.
> Awaiting explicit owner authorization.

## Stage 0 · Owner actions (AWS console, outside this environment)

1. Confirm `13.50.99.13` is an **Elastic IP** associated with `i-0ded15d17cecd8d93`
   (allocate + associate if not). *Expected effect:* the IP survives stop/start, so the
   certificate and clients stay valid.
2. Security group: add inbound **HTTPS, TCP 443, source 0.0.0.0/0** (keep 80 open for ACME;
   narrow SSH 22 to the owner's IP if possible).
   *Validation:* `Test-NetConnection 13.50.99.13 -Port 443` succeeds only after nginx listens.
3. Decide whether to rotate the EC2 key pair and app secrets (see 04 §B/C).

Rollback: remove the 443 rule / disassociate the EIP at will; no app impact.

## Stage 1 · Desktop app upgrade (before the server redirect)

Reason: an HTTP→HTTPS **301** is fine for GETs, but desktop clients that POST to the old
origin may not follow the redirect safely. Ship the new Electron build first.

```powershell
# apply diffs from 03 (main.cjs default https, server.cjs https transport, vite proxy doc)
cd "D:\Trade Journal\frontend"
npm.cmd test; npm.cmd run build; npm.cmd run lint
npm.cmd run electron:dist
```
Then install `release\Trade Journal Setup 1.0.0.exe` (users: 2–3).

*Expected effect:* the app points at `https://13.50.99.13`; until the server has TLS, its API
calls fail with a clear "cannot reach server" error (acceptable window).
*Risk:* users cannot work until Stage 3. Mitigation: do Stage 1–3 in one maintenance window, or
keep `TJ_API_URL=http://13.50.99.13` as a temporary override.
*Rollback:* reinstall the previous installer (kept in `release/` history) or set
`TJ_API_URL=http://13.50.99.13`.

## Stage 2 · Certbot installation

As in 02 Step A. No service impact.
*Validation:* `certbot --version` ≥ 5.4. *Rollback:* `sudo rm -rf /opt/certbot /usr/local/bin/certbot`.

## Stage 3 · Obtain the certificate (staging first, then production)

As in 02 Steps B/C. During issuance, port 80 must serve the challenge directory.
*Impact:* briefly reconfiguring nginx (reload, not restart) - the API keeps running.
*Risk:* rate limits (mitigated by staging first), security group missing 80 (it is open).
*Validation:* `sudo certbot certificates` lists `13.50.99.13` with the shortlived profile.
*Rollback:* `sudo certbot delete --cert-name 13.50.99.13`; nginx untouched until Stage 4.

## Stage 4 · Switch nginx to HTTPS

```bash
sudo cp /etc/nginx/sites-available/trade-journal /etc/nginx/sites-available/trade-journal.bak
sudo install -m 644 <new config from 02 Step D> /etc/nginx/sites-available/trade-journal
sudo nginx -t && sudo systemctl reload nginx
```
*Expected effect:* `https://13.50.99.13/health` → 200 with trusted cert; `http://` → 301;
ACME path still served.
*Validation (from the internet, not just localhost):*
```bash
curl -sI http://13.50.99.13/health                 # 301
curl -s  https://13.50.99.13/health                # {"status":"ok"}
curl -s  https://13.50.99.13/api/v1/auth/me        # 401 envelope
openssl s_client -connect 13.50.99.13:443 </dev/null 2>/dev/null | openssl x509 -noout -subject -dates -ext subjectAltName
```
Plus an app login (browser and Electron), and a session-persistence check in the desktop app.
*Risk:* wrong certificate path (nginx -t catches config syntax, not a missing file until reload)
→ mitigate by verifying the paths exist first.
*Rollback:* `sudo cp ...trade-journal.bak ...; sudo nginx -t && sudo systemctl reload nginx`
(back to HTTP in seconds). The backend never stopped.

## Stage 5 · Backend env update (authorized production change)

`CORS_ORIGINS=["https://13.50.99.13"]` in `/etc/trade-journal/trade-journal.env`, then
`sudo systemctl restart trade-journal`.
*Validation:* `/health` 200 over HTTPS; login works; logs free of startup errors.
*Rollback:* restore the previous env line and restart (keep a `.bak`).

## Stage 6 · Renewal automation + monitoring

Install the deploy hook and timer (02 Step E).
*Validation:* `sudo certbot renew --dry-run`; confirm `systemctl list-timers | grep certbot`.
*Rollback:* `sudo systemctl disable --now certbot-renew.timer`.

## Stage 7 · Backups and secrets (independent of TLS)

Execute plan 04 (key move, `.gitignore`, backup units, off-instance storage, restore test).
*Rollback:* disable the timer and restore the previous `authorized_keys`/env backups.

## Overall risks

| Risk | Severity | Mitigation |
|---|---|---|
| IP not Elastic → IP change breaks cert + clients | High | Stage 0.1 |
| Renewal failure → outage within 6 days | High | timer + deploy hook + expiry monitoring |
| 443 rule not added → TLS unreachable | High | Stage 0.2 + external validation |
| Old desktop clients POST to HTTP → may not follow 301 | Medium | Stage 1 before Stage 4 |
| Staging cert accidentally used in production | Low | explicit delete + reissue |
| Browser `Secure` cookie behaviour differs until HTTPS | Medium | switch over HTTPS before logging in from a browser |

## Go/No-Go checklist

- [ ] Elastic IP confirmed
- [ ] 443 inbound allowed
- [ ] New desktop build distributed (or maintenance window accepted)
- [ ] Staging certificate validated over HTTPS
- [ ] Rollback config saved (`trade-journal.bak`)
- [ ] Owner available during the window (2–3 users notified)
