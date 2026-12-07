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
npm run typecheck
node --experimental-strip-types --no-warnings=ExperimentalWarning --test --test-concurrency=1 \
  test/wholesale-invoices-api.test.mjs test/wholesale-history-api.test.mjs \
  test/wholesale-standing-request.test.mjs
node --test --test-concurrency=1 \
  test/wholesale-invoice-pagination.e2e.test.mjs test/wholesale-order-pagination.e2e.test.mjs \
  test/wholesale-standing-changes.e2e.test.mjs test/wholesale.e2e.test.mjs \
  test/wholesale-standing-request.e2e.test.mjs
node node_modules/wrangler/bin/wrangler.js deploy --dry-run
