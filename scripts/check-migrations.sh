#!/bin/sh
# Alchemy refuses to deploy when a new migration sorts before one it has applied.
# Usage: scripts/check-migrations.sh <main>
set -eu
folder=apps/server/migrations
old=$(git ls-tree --name-only "$1" "$folder/" | sort)
last=$(echo "$old" | tail -1)
for file in "$folder"/*.sql; do
  echo "$old" | grep -qxF "$file" && continue
  if [ "$(printf '%s\n%s\n' "$file" "$last" | sort | tail -1)" != "$file" ]; then
    echo "$file sorts before $last, which is in main. Rename it to the next free number."
    exit 1
  fi
done
