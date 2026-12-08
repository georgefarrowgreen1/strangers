#!/usr/bin/env bash
set -euo pipefail

mkdir /tmp/app
cd /tmp/app
tar -xf /tmp/source.tar
git init -q
git add -f .
npm ci --no-audit --no-fund
npm install --no-save --no-audit --no-fund playwright@1.63.0
npm run build
npm run build:retail-preview
node /tmp/production-audit-live-check.mjs --package public "$WORKERS_CI_COMMIT_SHA"
npm run typecheck
node --experimental-strip-types --no-warnings=ExperimentalWarning --test --test-concurrency=1 \
  test/admin-assets.test.mjs test/security-boundary.test.mjs
node --test --test-concurrency=1 test/admin-settings.e2e.test.mjs
node --test --test-name-pattern='mobile checkout keeps the collection date|stalled collection hours offer a retry' \
  test/consumer-storefront.e2e.test.mjs
node node_modules/wrangler/bin/wrangler.js deploy --dry-run
