#!/usr/bin/env bash
# upload.sh <how the bucket's name begins>
# Loads the files that phones need to write down speech, and puts them into the bucket. What the app
# asks for is in packages/api/src/speech.ts. Older versions stay, because older apps ask for them.
set -euo pipefail
prefix=$1
here=$(cd "$(dirname "$0")" && pwd)
version=$(node -p "require('$here/../../packages/api/src/speech.ts').SPEECH_VERSION")
folder=$(mktemp -d)

wrangler() { pnpm dlx wrangler@4.177.0 "$@"; }

bucket=$(wrangler r2 bucket list --jurisdiction eu | grep -oE "$prefix[a-z0-9-]*" | head -1 || true)
[ -n "$bucket" ] || { echo "Found no bucket that begins with $prefix. Deploy the server first"; exit 1; }

node -p "require('$here/../../packages/api/src/speech.ts').SPEECH_FILES.join('\n')" > "$folder/files"
while read -r file; do
  curl --fail --silent --show-error --location --retry 5 --output "$folder/$file" \
    "https://github.com/dkaraush/tinyasr/raw/$version/models/$file"
  # Exactly the ones that were tried out.
  grep " $file\$" "$here/files.sha256" | (cd "$folder" && sha256sum --check --strict -)
done < "$folder/files"

while read -r file; do
  for try in 1 2 3; do
    wrangler r2 object put "$bucket/speech/$version/$file" --file "$folder/$file" \
      --content-type application/gzip --remote --jurisdiction eu < /dev/null > /dev/null && break
    [ "$try" = 3 ] && { echo "Could not put $file"; exit 1; }
    sleep $((try * 10))
  done
  echo "$file is there"
done < "$folder/files"
