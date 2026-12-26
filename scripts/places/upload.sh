#!/usr/bin/env bash
# upload.sh <folder from packPlaces.ts> <how the bucket's name begins>
# Each file replaces its older one. A server that remembers the older one notices, and reads again.
set -euo pipefail
folder=$1
prefix=$2

# The first deploy makes the bucket, and can run at the same time as this.
for try in $(seq 20); do
  bucket=$(pnpm dlx wrangler@4.177.0 r2 bucket list --jurisdiction eu | grep -oE "$prefix[a-z0-9-]*" | head -1 || true)
  [ -n "$bucket" ] && break
  echo "There is no bucket yet"
  sleep 30
done
[ -n "$bucket" ] || { echo "Found no bucket that begins with $prefix"; exit 1; }

put() {
  for try in 1 2 3; do
    pnpm dlx wrangler@4.177.0 r2 object put "$1/$(basename "$2")" --remote --jurisdiction eu --file "$2" > /dev/null && return
    sleep $((try * 10))
  done
  echo "Could not put $2"
  return 1
}
export -f put
find "$folder" -type f -print0 | xargs -0 -P 6 -I{} bash -c 'put "$0" "$1"' "$bucket" {}
echo "Put $(find "$folder" -type f | wc -l) files into $bucket"
