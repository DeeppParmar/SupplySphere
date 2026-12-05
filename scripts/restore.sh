#!/usr/bin/env bash
set -euo pipefail
DUMP_FILE="${1:?Usage: restore.sh <path-to-dump>}"
pg_restore --clean --if-exists --no-owner --dbname="${DATABASE_URL:?DATABASE_URL must be set}" "$DUMP_FILE"
echo "Restored from $DUMP_FILE"
