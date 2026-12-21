#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/trade-journal}"
BACKUP_ROOT="${BACKUP_ROOT:-/var/backups/trade-journal}"
UPLOAD_DIR="${UPLOAD_DIR:-/var/lib/trade-journal/uploads}"
DB_NAME="${DB_NAME:-tradejournal}"
DB_USER="${DB_USER:-tradejournal}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
ENC_KEY_FILE="${ENC_KEY_FILE:-/etc/trade-journal/backup.key}"

TS=$(date -u +"%Y%m%dT%H%M%SZ")
DB_DIR="$BACKUP_ROOT/database"
FILE_DIR="$BACKUP_ROOT/screenshots"
MANIFEST_DIR="$BACKUP_ROOT/manifests"
LOG_DIR="$BACKUP_ROOT/logs"
mkdir -p "$DB_DIR" "$FILE_DIR" "$MANIFEST_DIR" "$LOG_DIR"

LOG_FILE="$LOG_DIR/backup-$TS.log"
exec > >(tee -a "$LOG_FILE") 2>&1

echo "Starting backup $TS"

# Database backup (custom format)
DB_FILE="$DB_DIR/db-$TS.dump"
pg_dump -U "$DB_USER" -d "$DB_NAME" -Fc -f "$DB_FILE"
sha256sum "$DB_FILE" | awk '{print $1}' > "$DB_FILE.sha256"

# Screenshots backup
FILE_ARCHIVE="$FILE_DIR/screenshots-$TS.tar.gz"
tar -C "$UPLOAD_DIR" -czf "$FILE_ARCHIVE" .
sha256sum "$FILE_ARCHIVE" | awk '{print $1}' > "$FILE_ARCHIVE.sha256"

# Manifest
MANIFEST="$MANIFEST_DIR/manifest-$TS.json"
cat > "$MANIFEST" <<EOF
{
  "backup_id": "$TS",
  "created_at": "$(date -u +"%Y-%m-%dT%H:%M:%SZ")",
  "database_file": "database/db-$TS.dump",
  "screenshots_archive": "screenshots/screenshots-$TS.tar.gz",
  "db_sha256": "$(cat "$DB_FILE.sha256")",
  "files_sha256": "$(cat "$FILE_ARCHIVE.sha256")",
  "db_size": $(stat -c%s "$DB_FILE"),
  "files_size": $(stat -c%s "$FILE_ARCHIVE")
}
EOF

# Encryption (optional) using openssl aes-256-cbc with key file
if [ -f "$ENC_KEY_FILE" ]; then
  for f in "$DB_FILE" "$FILE_ARCHIVE"; do
    openssl enc -aes-256-cbc -salt -pbkdf2 -in "$f" -out "$f.enc" -pass "file:$ENC_KEY_FILE"
    rm -f "$f"
    mv "$f.enc" "$f"
  done
  echo "Encrypted backups"
fi

# Retention
find "$DB_DIR" -name 'db-*.dump' -mtime +"$RETENTION_DAYS" -delete
find "$FILE_DIR" -name 'screenshots-*.tar.gz' -mtime +"$RETENTION_DAYS" -delete
find "$MANIFEST_DIR" -name 'manifest-*.json' -mtime +"$RETENTION_DAYS" -delete

echo "Backup completed $TS"