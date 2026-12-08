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
STRANGERS_PRIOR_ASSETS_REF=HEAD npm run build
node /tmp/production-audit-live-check.mjs --package public "$WORKERS_CI_COMMIT_SHA"
node /tmp/production-audit-live-check.mjs --fixture "$PWD" "$WORKERS_CI_COMMIT_SHA"
npm run typecheck
node --experimental-strip-types --no-warnings=ExperimentalWarning --test --test-concurrency=1 \
  test/production-smoke.test.mjs test/production-architecture.test.mjs test/production-guards.test.mjs
node --experimental-strip-types --no-warnings=ExperimentalWarning --test --test-concurrency=1 \
  test/wholesale-invoices-api.test.mjs test/crm-account-billing.test.mjs test/quickbooks-webhook-security.test.mjs
node --experimental-strip-types --no-warnings=ExperimentalWarning --test --test-concurrency=1 \
  test/wholesale-dispatch-queue.test.mjs
node --experimental-strip-types --no-warnings=ExperimentalWarning --test --test-concurrency=1 \
  --test-name-pattern='^Staff and Admin order commits require the original session and current permission$' \
  test/request-lifetime.test.mjs
node --experimental-strip-types --no-warnings=ExperimentalWarning --test --test-concurrency=1 \
  --test-name-pattern='^(Concurrent sends and exact retries recover one durable operation and one remote invoice|Manual export queueing requires the initiating Admin session until the job is saved)$' \
  test/quickbooks-export-api.test.mjs
node node_modules/wrangler/bin/wrangler.js deploy --dry-run
