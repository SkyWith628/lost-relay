#!/usr/bin/env bash
# Push main, then rebuild each desk branch as main plus a SITE file, so each Netlify
# branch deploy publishes its own desk. Desk branches are generated: never edit them.
set -euo pipefail
cd "$(dirname "$0")/.."
git push origin main
start=$(git rev-parse --abbrev-ref HEAD)
for desk in hanbit-metro bluebus daybreak-cafe civic-police; do
  git checkout -q -B "$desk" main
  printf "%s\nfrom main %s at %s\n" "$desk" "$(git rev-parse --short main)" "$(date -u +%FT%TZ)" > sites/relay/SITE
  git add sites/relay/SITE
  git commit -q -m "Publish the $desk desk from this branch"
  git push -q --force origin "$desk"
  echo "pushed $desk"
done
git checkout -q "$start"
