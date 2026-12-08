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
node /tmp/production-audit-live-check.mjs --package public "$WORKERS_CI_COMMIT_SHA"
node /tmp/production-audit-live-check.mjs --fixture "$PWD" "$WORKERS_CI_COMMIT_SHA"
npm run typecheck
node --test --test-concurrency=1 \
  test/wholesale-customer-ui.e2e.test.mjs test/wholesale-invoice-pagination.e2e.test.mjs \
  test/wholesale-session-security.e2e.test.mjs test/session-backoff.e2e.test.mjs \
  test/consumer-editor-seo.e2e.test.mjs
node node_modules/wrangler/bin/wrangler.js deploy --dry-run
