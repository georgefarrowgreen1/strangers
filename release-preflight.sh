#!/usr/bin/env bash
set -euo pipefail

mkdir /tmp/app
cd /tmp/app
git init -q
tar -xf /tmp/base-assets.tar
git add -f public
git -c user.name=Preflight -c user.email=preflight@example.invalid commit -qm 'Reviewed production assets'
rm -r public
tar -xf /tmp/source.tar
git add -f .
npm ci --no-audit --no-fund
npm install --no-save --no-audit --no-fund playwright@1.63.0
STRANGERS_PRIOR_ASSETS_REF=HEAD npm run build
node /tmp/production-audit-live-check.mjs --package public "$WORKERS_CI_COMMIT_SHA"
node /tmp/production-audit-live-check.mjs --fixture "$PWD" "$WORKERS_CI_COMMIT_SHA"
npm run typecheck
node --experimental-strip-types --no-warnings=ExperimentalWarning --test --test-concurrency=1 \
  test/wholesale-catalogue.test.mjs test/wholesale-minimum.test.mjs
node --test --test-concurrency=1 \
  test/wholesale-basket-collection.e2e.test.mjs test/wholesale-minimum.e2e.test.mjs test/wholesale-multi-site.e2e.test.mjs
node node_modules/wrangler/bin/wrangler.js deploy --dry-run
