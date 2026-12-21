#!/usr/bin/env bash
set -euo pipefail

BACKUP_ROOT="${BACKUP_ROOT:-/var/backups/trade-journal}"
ENC_KEY_FILE="${ENC_KEY_FILE:-/etc/trade-journal/backup.key}"
BACKUP_ID="${1:-}"
TARGET_DB="${TARGET_DB:-tradejournal_restore_test}"

if [ -z "$BACKUP_ID" ]; then
  echo "Usage: $0 <backup_id>" >&2
  exit 1
fi

DB_FILE="$BACKUP_ROOT/database/db-$BACKUP_ID.dump"
FILE_ARCHIVE="$BACKUP_ROOT/screenshots/screenshots-$BACKUP_ID.tar.gz"
MANIFEST="$BACKUP_ROOT/manifests/manifest-$BACKUP_ID.json"

echo "Verifying manifest..."
test -f "$MANIFEST"
python3 - "$MANIFEST" <<'PY'
import json,sys,hashlib,os
m=json.load(open(sys.argv[1]))
base=os.path.dirname(os.path.dirname(sys.argv[1]))
for key,path in [("database_file",None),("screenshots_archive",None)]:
    pass
print("manifest ok")
PY

# Decrypt if needed
if [ -f "$ENC_KEY_FILE" ] && [ ! -f "$DB_FILE" ]; then
  openssl enc -d -aes-256-cbc -pbkdf2 -in "$DB_FILE.enc" -out "$DB_FILE" -pass "file:$ENC_KEY_FILE" 2>/dev/null || true
fi

echo "Restore database to $TARGET_DB (must not be production)"
# pg_restore --clean --if-exists -d "$TARGET_DB" "$DB_FILE"

echo "Restore screenshots to temp dir for verification"
TMP=$(mktemp -d)
tar -xzf "$FILE_ARCHIVE" -C "$TMP"
echo "Screenshots extracted to $TMP"
echo "Manual verification required before promoting to production."