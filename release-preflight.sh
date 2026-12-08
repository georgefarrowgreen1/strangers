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
  test/quickbooks-migration.test.mjs test/quickbooks-number-conflict.test.mjs test/wholesale-invoice-pdf.test.mjs
node --experimental-strip-types --no-warnings=ExperimentalWarning --test --test-concurrency=1 \
  test/quickbooks-export-api.test.mjs test/auto-invoicing.test.mjs
node --experimental-strip-types --no-warnings=ExperimentalWarning --test --test-concurrency=1 \
  --test-name-pattern='verified foreign invoice' test/quickbooks-history-routing.test.mjs
node --test --test-concurrency=1 --test-name-pattern='number conflict|number correction|next available' \
  test/quickbooks.e2e.test.mjs test/auto-invoicing.e2e.test.mjs
node --test --test-concurrency=1 \
  test/consumer-editor-responsivelayout.e2e.test.mjs test/consumer-editor-seo.e2e.test.mjs
node node_modules/wrangler/bin/wrangler.js deploy --dry-run
