#!/usr/bin/env bash
# Logical backup of a clinic database (schema + data) to a timestamped,
# compressed file. Supabase also keeps its own daily backups; this gives the
# clinic a copy it controls.
#
# Usage:  SUPABASE_DB_URL='postgresql://postgres:...@db.<ref>.supabase.co:5432/postgres' \
#         ./scripts/backup.sh [output-dir]
#
# Restore into an EMPTY database with:
#   pg_restore --no-owner --no-privileges -d "$TARGET_DB_URL" <file>.dump
set -euo pipefail

: "${SUPABASE_DB_URL:?Set SUPABASE_DB_URL to the database connection string}"
OUT_DIR="${1:-backups}"
mkdir -p "$OUT_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
FILE="$OUT_DIR/clinic-$STAMP.dump"

pg_dump "$SUPABASE_DB_URL" \
  --format=custom --compress=9 --no-owner --no-privileges \
  --schema=public --schema=auth --schema=storage \
  --file="$FILE"

echo "Backup written: $FILE ($(du -h "$FILE" | cut -f1))"
echo "Keep it encrypted and off the clinic's laptop — it contains patient records."
