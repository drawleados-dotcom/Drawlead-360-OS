#!/usr/bin/env bash
# Nightly logical backup of the Drawlead OS database.
#
#   DIRECT_DATABASE_URL=postgresql://... BACKUP_DIR=/var/backups/drawlead \
#   BACKUP_AGE_RECIPIENT=age1... ./scripts/backup-db.sh
#
# - pg_dump custom format (compressed, restorable with pg_restore)
# - encrypted with `age` when BACKUP_AGE_RECIPIENT is set (recommended: health data)
# - keeps the newest $KEEP_DAYS days
#
# Restore:  age -d -i key.txt backup.dump.age > backup.dump
#           pg_restore --clean --no-owner -d "$TARGET_DATABASE_URL" backup.dump
set -euo pipefail

: "${DIRECT_DATABASE_URL:?Set DIRECT_DATABASE_URL (owner connection)}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
KEEP_DAYS="${KEEP_DAYS:-30}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$BACKUP_DIR"

OUT="$BACKUP_DIR/drawlead-$STAMP.dump"
pg_dump --format=custom --no-owner --dbname="$DIRECT_DATABASE_URL" --file="$OUT"

if [[ -n "${BACKUP_AGE_RECIPIENT:-}" ]]; then
  age -r "$BACKUP_AGE_RECIPIENT" -o "$OUT.age" "$OUT"
  rm -f "$OUT"
  OUT="$OUT.age"
else
  echo "WARNING: backup is not encrypted (set BACKUP_AGE_RECIPIENT)" >&2
fi

find "$BACKUP_DIR" -name 'drawlead-*.dump*' -type f -mtime +"$KEEP_DAYS" -delete
echo "Backup written: $OUT"
