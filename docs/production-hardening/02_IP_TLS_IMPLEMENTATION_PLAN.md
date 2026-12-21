# 02 — IP TLS Implementation Plan

> Goal: publicly trusted HTTPS for `https://13.50.99.13` using a Let's Encrypt
> **IP-address certificate** (short-lived profile). No domain is purchased.
> **Status: PLAN ONLY - nothing below has been executed.**

## Facts from the official documentation

Sources: <https://letsencrypt.org/2026/03/11/shorter-certs-certbot> and
<https://letsencrypt.org/2026/01/15/6day-and-ip-general-availability>.

- IP certificates are generally available; they are valid **160 hours (6 days)** and **must**
  use the `shortlived` certificate profile.
- Certbot **5.3+** has `--ip-address`; **5.4+** adds `webroot` support for IP addresses.
- Certbot's `nginx` installer does **not** support IP certificates → nginx is configured by hand.
- Certificate files: `/etc/letsencrypt/live/13.50.99.13/fullchain.pem` and `privkey.pem`.
- Renewal needs a **deploy hook** that reloads nginx, because the installer cannot do it.
- Validation: HTTP-01 via webroot (port 80 must keep serving `/.well-known/acme-challenge/`).
- Always validate against `--staging` first to avoid burning production rate limits.

## Step A · Install Certbot 5.4+

Ubuntu's apt package is 4.0.0 (too old, OBSERVED). Use an isolated venv:

```bash
sudo apt-get update
sudo apt-get install -y python3-venv
sudo python3 -m venv /opt/certbot
sudo /opt/certbot/bin/pip install --upgrade pip
sudo /opt/certbot/bin/pip install "certbot>=5.4"
sudo ln -sf /opt/certbot/bin/certbot /usr/local/bin/certbot
certbot --version   # expect 5.4 or later
```

(Alternative: install/enable `snapd` and `snap install --classic certbot` - the official
recommendation, but snapd is in an inconsistent state on this host per the assessment.)

## Step B · nginx HTTP block (webroot + redirect)

Before requesting the certificate, port 80 must serve the challenge directory. Proposed
`/etc/nginx/sites-available/trade-journal` HTTP part:

```nginx
# HTTP: ACME challenge + redirect everything else
server {
    listen 80 default_server;
    server_name _;

    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
        default_type text/plain;
    }

    location / {
        return 301 https://$host$request_uri;
    }
}
```

```bash
sudo mkdir -p /var/www/certbot
sudo nginx -t && sudo systemctl reload nginx
```

> During the very first issuance there is no 443 server yet, so the redirect would break
> the rest of the site for a few minutes - acceptable for 2–3 users, or temporarily serve
> the old config and add the redirect only after the 443 block exists (recommended order in 05).

## Step C · Request the certificate (staging first)

```bash
sudo certbot certonly --staging \
  --preferred-profile shortlived \
  --webroot --webroot-path /var/www/certbot \
  --ip-address 13.50.99.13 \
  --email <owner-email> --agree-tos --non-interactive
```

Expected effect: a *staging* certificate in `/etc/letsencrypt/live/13.50.99.13/`.
Then configure nginx (Step D), verify HTTPS works with the staging cert (ignore the browser's
untrusted-CA warning), and only then request the production certificate:

```bash
sudo certbot delete --cert-name 13.50.99.13          # discard the staging cert
sudo certbot certonly \
  --preferred-profile shortlived \
  --webroot --webroot-path /var/www/certbot \
  --ip-address 13.50.99.13 \
  --email <owner-email> --agree-tos --non-interactive
```

Rate-limit note: production renewals happen roughly every 4 days (renewal window opens at
~2/3 of the 6-day lifetime) → ~2 issuances/week, well under Let's Encrypt duplicate limits;
the staging round avoids accidental exhaustion.

## Step D · nginx HTTPS block

Full proposed file (HTTP redirect + 443):

```nginx
# --- HTTP: only ACME challenge, everything else -> HTTPS ---
server {
    listen 80 default_server;
    server_name _;

    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
        default_type text/plain;
    }

    location / {
        return 301 https://$host$request_uri;
    }
}

# --- HTTPS ---
server {
    listen 443 ssl default_server;
    server_name _;

    ssl_certificate     /etc/letsencrypt/live/13.50.99.13/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/13.50.99.13/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_prefer_server_ciphers off;
    ssl_session_cache shared:SSL:10m;
    ssl_session_timeout 1d;

    client_max_body_size 15M;

    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "DENY" always;
    add_header Referrer-Policy "same-origin" always;

    location /api/ {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location = /health {
        proxy_pass http://127.0.0.1:8000;
    }

    location / {
        return 404;
    }
}
```

Notes:
- `X-Forwarded-For` is added (the previous config only had `X-Real-IP`); the rate limiter
  already prefers `X-Real-IP`, so both work.
- **HSTS is intentionally omitted** at first: a browsable IP endpoint with a 6-day cert
  should not be pinned for a year if renewal ever breaks. Add
  `add_header Strict-Transport-Security "max-age=2592000" always;` later if desired.
- Concentricity/design is unaffected - this is server-side only.

## Step E · Renewal automation

```bash
# deploy hook: reload nginx after every successful renewal
sudo mkdir -p /etc/letsencrypt/renewal-hooks/deploy
sudo tee /etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh >/dev/null <<'EOF'
#!/bin/sh
systemctl reload nginx
EOF
sudo chmod 755 /etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh

# daily renewal attempt (cert renews ~every 4 days; daily is plenty)
sudo tee /etc/systemd/system/certbot-renew.service >/dev/null <<'EOF'
[Unit]
Description=Certbot renewal (IP certificate)
[Service]
Type=oneshot
ExecStart=/usr/local/bin/certbot renew --quiet
EOF
sudo tee /etc/systemd/system/certbot-renew.timer >/dev/null <<'EOF'
[Unit]
Description=Daily certbot renewal
[Timer]
OnCalendar=*-*-* 03:17:00
RandomizedDelaySec=1800
Persistent=true
[Install]
WantedBy=timers.target
EOF
sudo systemctl daemon-reload
sudo systemctl enable --now certbot-renew.timer
```

Monitoring (6-day certs mean a silent renewal failure locks users out within a week):
`openssl s_client -connect 13.50.99.13:443 </dev/null 2>/dev/null | openssl x509 -noout -enddate`
checked weekly, or a simple cron that alerts when < 3 days remain.

## Expected effects

- `https://13.50.99.13/health` → `{"status":"ok"}` with a publicly trusted certificate.
- `http://13.50.99.13/*` → 301 to HTTPS (except the ACME path).
- uvicorn and PostgreSQL remain loopback-only.

## Risks

| Risk | Mitigation |
|---|---|
| Security group still blocks 443 | Owner opens HTTPS rule (required, plan 05 step 0) |
| Public IP changes (if not Elastic IP) | Confirm Elastic IP first (assessment §1) |
| Renewal silently fails → outage in ≤ 6 days | timer + deploy hook + weekly expiry check / alert |
| Staging certificate left installed | Explicit delete + reissue in Step C |
| Rate limits during trial and error | Always test with `--staging` |
| Certbot 5.4+ unavailable via pip | Fallback to snapd route |

## Validation procedure

```bash
curl -vI https://13.50.99.13/health            # from the internet: 200 + trusted cert
curl -sI http://13.50.99.13/health             # 301 -> https
curl -s http://13.50.99.13/.well-known/acme-challenge/ping  # served from webroot (404 file ok, not redirect)
sudo certbot certificates                     # shows 13.50.99.13, shortlived
openssl s_client -connect 13.50.99.13:443 </dev/null 2>/dev/null | openssl x509 -noout -subject -dates -ext subjectAltName
curl -s https://13.50.99.13/api/v1/auth/me     # {"detail":"Not authenticated"} over HTTPS
```

## Rollback

```bash
sudo cp /etc/nginx/sites-available/trade-journal.bak /etc/nginx/sites-available/trade-journal
sudo nginx -t && sudo systemctl reload nginx     # back to HTTP-only on :80
sudo systemctl disable --now certbot-renew.timer
# certificates can stay on disk (harmless); revoke only if the key leaked:
# sudo certbot revoke --cert-name 13.50.99.13
```
The application (uvicorn/PostgreSQL) is never stopped by any step above.
