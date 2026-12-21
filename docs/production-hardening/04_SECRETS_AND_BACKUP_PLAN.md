# 04 — Secrets & Backup Plan

> Separate plan for credentials and data protection. **No change has been made.**
> Secret *values* are never reproduced here - only names and locations.

## A. Move the EC2 private key out of the project

Current: `D:\Trade Journal\Trade-Journal-Backend.pem` (inside the project folder).

Proposed:
```powershell
New-Item -ItemType Directory -Force "$env:USERPROFILE\.ssh" | Out-Null
Move-Item "D:\Trade Journal\Trade-Journal-Backend.pem" "$env:USERPROFILE\.ssh\Trade-Journal-Backend.pem"
# keep the owner-only ACL:
$k = "$env:USERPROFILE\.ssh\Trade-Journal-Backend.pem"
icacls $k /inheritance:r; icacls $k /grant:r "$($env:USERNAME):(R)"
```
Then always use `ssh -i "$env:USERPROFILE\.ssh\Trade-Journal-Backend.pem" ubuntu@13.50.99.13`.
Optionally add `~/.ssh/config`:
```
Host trade-journal
  HostName 13.50.99.13
  User ubuntu
  IdentityFile ~/.ssh/Trade-Journal-Backend.pem
```

## B. Exposure assessment

| Item | Where it lives | Exposure status |
|---|---|---|
| EC2 private key `.pem` | project folder → moved by plan A | **UNKNOWN**: it sat in a folder that may have been archived, copied, or shared. Not in any git repo (the project has none). Decision needed: rotate as a precaution. |
| `backend/.env` (dev) | project folder | Contains a dev `SECRET_KEY` and no production DB password. Low impact, but regenerate the dev secret for hygiene. |
| `/etc/trade-journal/trade-journal.env` (prod) | server, 600, app user | Not exposed on disk; root/app-user only. |
| PostgreSQL password (prod) | inside the env file | Rotate only together with the env file update. |
| `Trade-Journal-Backend.pem` permissions | tightened earlier to the owner only | Still inside the project folder until plan A runs. |

## C. Rotation procedure (only if exposure is confirmed or as precaution)

EC2 key-pair rotation (owner in AWS console; requires a brief authorized window - **not** part of the read-only phase):
1. AWS console → EC2 → Key Pairs → create a new key pair (downloads once).
2. Append the new public key to `/home/ubuntu/.ssh/authorized_keys` on the instance (ssh with the old key).
3. Verify login with the new key.
4. Remove the old public key from `authorized_keys`, delete the old key pair in the console.
5. Delete the old `.pem` from this machine; store the new one in `~/.ssh`.

For the application secrets (`SECRET_KEY`, DB password, backup key) - requires an authorized window and a service restart:
```bash
sudo cp /etc/trade-journal/trade-journal.env /etc/trade-journal/trade-journal.env.bak   # owner-only
# edit the values, then:
sudo -u postgres psql -c "ALTER ROLE tradejournal WITH PASSWORD '<new>'"   # matches DATABASE_URL
sudo systemctl restart trade-journal
```
Rotating `SECRET_KEY` logs everyone out (sessions are DB-backed but cookies are signed/sealed by it).

## D. Keep secrets out of archives and source control

No git repository exists in the project folder, but add a root `.gitignore` now so the first `git init` cannot leak:
```
backend/.env
.env
*.pem
*.key
backend/trade_journal.db
uploads/
backups/
node_modules/
.venv/
__pycache__/
dist/
release/
```
Also exclude these paths from any zip/backup of the project folder.

## E. Automated encrypted backups

The repo already ships `scripts/backup.sh` (pg_dump custom format + screenshots tar + manifest + sha256 + optional AES-256 via openssl), `restore.sh`, and systemd units. What is missing on the host: the `tradebackup` user, the key file, the units, and off-instance storage.

1. Create the backup key file (the env already has `BACKUP_ENCRYPTION_KEY`; `backup.sh` reads `/etc/trade-journal/backup.key`):
   ```bash
   sudo sh -c 'grep ^BACKUP_ENCRYPTION_KEY= /etc/trade-journal/trade-journal.env | cut -d= -f2- > /etc/trade-journal/backup.key'
   sudo chmod 600 /etc/trade-journal/backup.key
   sudo chown tradebackup:tradebackup /etc/trade-journal/backup.key
   ```
2. `useradd --system --home /var/backups/trade-journal tradebackup`, directories owned accordingly, plus `/etc/trade-journal/backup.env` (`APP_DIR`, `BACKUP_ROOT`, `UPLOAD_DIR`, `ENC_KEY_FILE`).
3. `pg_dump` as the backup user needs DB access: grant `CONNECT` + read on the `tradejournal` DB, or run the unit as a user with a read-only PG role.
4. Install `deployment/systemd/trade-journal-backup.{service,timer}` → `systemctl enable --now trade-journal-backup.timer`.
5. Verify: `systemctl list-timers | grep backup`, then `sudo systemctl start trade-journal-backup.service` and inspect the manifest/log.

## F. Store backups outside the EC2 instance

The documented limitation of same-instance backups is real (volume loss = no backups).
Options (owner chooses):
- **S3 (recommended, cheapest)**: create a private bucket with versioning + lifecycle (e.g. 30 days); attach an IAM role to the instance with `s3:PutObject` only; add an `aws s3 sync /var/backups/trade-journal s3://<bucket>/trade-journal/` step to the backup unit (install `awscli` via apt).
- Or `scp`/`rclone` to another machine you control.

## G. Restoration test (required before trusting backups)

```bash
# pick a backup id from the manifest list
sudo -u postgres createdb tradejournal_restore_test
BACKUP_ID=<TS> TARGET_DB=tradejournal_restore_test \
  sudo -E bash /opt/trade-journal/scripts/restore.sh <TS>
# verify row counts against production (read-only):
sudo -u postgres psql -d tradejournal_restore_test -tAc "SELECT count(*) FROM trades"
sudo -u postgres psql -d tradejournal      -tAc "SELECT count(*) FROM trades"
# then drop the scratch DB
sudo -u postgres dropdb tradejournal_restore_test
```
Note: `restore.sh` currently verifies the manifest loosely and leaves `pg_restore` commented out - the plan must finish that step (uncomment `pg_restore --clean --if-exists -d "$TARGET_DB" "$DB_FILE"` with the production guard) before the test is meaningful. This is a code change to be scheduled with owner authorization.
