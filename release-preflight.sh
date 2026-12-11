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
STRANGERS_PRIOR_ASSETS_REF=HEAD WORKERS_CI=1 WORKERS_CI_BRANCH=main \
  node node_modules/wrangler/bin/wrangler.js deploy --dry-run
node /tmp/production-audit-live-check.mjs --package public "$WORKERS_CI_COMMIT_SHA"
node /tmp/production-audit-live-check.mjs --fixture "$PWD" "$WORKERS_CI_COMMIT_SHA"
npm run typecheck
node --experimental-strip-types --no-warnings=ExperimentalWarning --test --test-concurrency=1 \
  test/production-smoke.test.mjs test/production-guards.test.mjs test/migration.test.mjs test/request-lifetime.test.mjs test/quickbooks-migration.test.mjs \
  test/quickbooks-payment-receipts.test.mjs test/quickbooks-payment-reservations.test.mjs \
  test/quickbooks-number-conflict.test.mjs test/quickbooks-api.test.mjs test/quickbooks-app-settings.test.mjs test/quickbooks-export-api.test.mjs \
  test/quickbooks-webhook-security.test.mjs test/quickbooks-audit-fixes.test.mjs \
  test/quickbooks-history-feed.test.mjs test/quickbooks-history-scheduler.test.mjs \
  test/wholesale-invoices-api.test.mjs test/wholesale-tabs.test.mjs test/crm-account-billing.test.mjs
npm install --no-save --no-audit --no-fund playwright@1.63.0
node --test --test-concurrency=1 \
  test/payment-hub.e2e.test.mjs test/payment-hub-allocation.e2e.test.mjs test/payment-hub-work-queue.e2e.test.mjs \
  test/payment-hub-presentation.e2e.test.mjs test/payment-hub-billing-accounts.e2e.test.mjs \
  test/payment-hub-receipt-review.e2e.test.mjs test/payment-hub-refinements.e2e.test.mjs test/wholesale-invoices.e2e.test.mjs \
  test/rota-prepare.e2e.test.mjs \
  test/quickbooks.e2e.test.mjs test/admin-assets.e2e.test.mjs \
  test/admin-hide-figures.e2e.test.mjs test/release-assets.e2e.test.mjs \
  test/wholesale-accounts-emails-import.e2e.test.mjs \
  test/wholesale-tabs.e2e.test.mjs test/payroll-export.e2e.test.mjs \
  test/quickbooks-history-insights.e2e.test.mjs
