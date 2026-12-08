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
  test/branded-retail-package.test.mjs test/branded-retail.test.mjs
node --test --test-name-pattern='checkout recovers shopper details after a saved order retry is rejected|a rejected saved order leaves the new|checkout re-reviews basket and stock changes|a placement response from the former account|an older saved attempt|a renewed session for the same checkout account' \
  test/consumer-storefront.e2e.test.mjs
node node_modules/wrangler/bin/wrangler.js deploy --dry-run
