#!/usr/bin/env bash
set -euo pipefail
STAMP=$(date +%Y%m%d_%H%M%S)
mkdir -p backups
pg_dump "${DATABASE_URL:?DATABASE_URL must be set}" --format=custom --file="backups/supplysphere_${STAMP}.dump"
echo "Backup created: backups/supplysphere_${STAMP}.dump"
