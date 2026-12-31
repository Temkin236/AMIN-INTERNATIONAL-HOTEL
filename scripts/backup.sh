#!/usr/bin/env bash
# Usage: DATABASE_URL=... [BACKUP_DIR=backups] [KEEP=30] npm run db:backup
set -euo pipefail
: "${DATABASE_URL:?Set DATABASE_URL}"
dir="${BACKUP_DIR:-backups}"; keep="${KEEP:-30}"; mkdir -p "$dir"; umask 077
file="$dir/hotel-$(date -u +%Y%m%dT%H%M%SZ).dump"
pg_dump --format=custom --no-owner --no-privileges --file="$file.part" "$DATABASE_URL"
pg_restore --list "$file.part" > /dev/null # an unreadable dump must not count as a backup
mv "$file.part" "$file"
if [ -d "${STORAGE_DIR:-storage}" ]; then tar -czf "${file%.dump}-media.tgz" -C "${STORAGE_DIR:-storage}" .; fi
ls -1t "$dir"/hotel-*.dump | tail -n +"$((keep + 1))" | while read -r old; do rm -f "$old" "${old%.dump}-media.tgz"; done
echo "Saved $file"
