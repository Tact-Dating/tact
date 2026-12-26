#!/usr/bin/env bash
# upload.sh <folder from packPlaces.ts> <how the bucket's name begins>
# The new files go next to the old ones. Then the search changes over, and the old ones go.
set -euo pipefail
folder=$1
prefix=$2
new=$(date -u +%Y-%m-%d-%H%M)

wrangler() { pnpm dlx wrangler@4.177.0 "$@"; }
export -f wrangler

bucket=$(wrangler r2 bucket list --jurisdiction eu | grep -oE "$prefix[a-z0-9-]*" | head -1 || true)
[ -n "$bucket" ] || { echo "Found no bucket that begins with $prefix. Deploy the server first"; exit 1; }

# object put|delete <key> [--file ...]
object() {
  local what=$1 key=$2
  shift 2
  for try in 1 2 3; do
    wrangler r2 object "$what" "$key" --remote --jurisdiction eu "$@" > /dev/null && return
    sleep $((try * 10))
  done
  echo "Could not $what $key"
  return 1
}
export -f object

old=$(mktemp)
if ! wrangler r2 object get "$bucket/current.json" --remote --jurisdiction eu --file "$old"; then
  echo "There are no places yet"
  echo '{"folder":"","files":[]}' > "$old"
fi

ls "$folder" | xargs -P 6 -I{} bash -c 'object put "$0/{}" --file "$1/{}"' "$bucket/$new" "$folder"
ls "$folder" | jq -R . | jq -sc --arg folder "$new" '{folder: $folder, files: .}' > "$folder.json"
object put "$bucket/current.json" --file "$folder.json"
echo "The search uses $new now, with $(ls "$folder" | wc -l) files"

# Servers remember the old one for 10 minutes.
[ "$(jq '.files | length' "$old")" = 0 ] && exit
sleep 900
jq -r '.folder as $folder | .files[] | "\($folder)/\(.)"' "$old" |
  xargs -P 6 -I{} bash -c 'object delete "$0/{}"' "$bucket"
