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
  test/production-smoke.test.mjs test/production-architecture.test.mjs test/production-guards.test.mjs test/admin.test.mjs
node --experimental-strip-types --no-warnings=ExperimentalWarning --test --test-concurrency=1 \
  test/quickbooks-export-api.test.mjs test/auto-invoicing.test.mjs \
  test/migration.test.mjs test/quickbooks-migration.test.mjs
node --experimental-strip-types --no-warnings=ExperimentalWarning --test --test-concurrency=1 \
  test/quickbooks-payment-receipts.test.mjs test/quickbooks-payment-reservations.test.mjs \
  test/quickbooks-webhook-security.test.mjs test/crm-account-billing.test.mjs test/wholesale-invoices-api.test.mjs
node --experimental-strip-types --no-warnings=ExperimentalWarning --test --test-concurrency=1 \
  test/rota-prepare.test.mjs test/rota-planning-signals.test.mjs test/rota-staffing.test.mjs \
  test/rota-prepare-published.test.mjs test/rota-occurrences.test.mjs test/rota-fortnight.test.mjs \
  test/rota.test.mjs test/rota-week-review.test.mjs test/rota-changes.test.mjs test/bike-courier-hours.test.mjs
node --experimental-strip-types --no-warnings=ExperimentalWarning --test --test-concurrency=1 \
  --test-name-pattern='payroll|CSV exports' test/rota-leave-api.test.mjs test/production-audit.test.mjs
npm install --no-save --no-audit --no-fund playwright@1.63.0
node --test --test-concurrency=1 \
  test/payment-hub.e2e.test.mjs test/admin-assets.e2e.test.mjs test/admin-hide-figures.e2e.test.mjs \
  test/admin-settings.e2e.test.mjs test/crm-account-coffee.e2e.test.mjs \
  test/wholesale-dispatch-queue.e2e.test.mjs test/release-assets.e2e.test.mjs
node --test --test-concurrency=1 --test-name-pattern='Admin can open a held order|A preview order can be linked to a customer outside' \
  test/staff-orders-royal-mail.e2e.test.mjs test/admin-overview.e2e.test.mjs
ROTA_PREPARE_VERIFY_PACKAGED=1 ROTA_FORTNIGHT_VERIFY_PACKAGED=1 node --test --test-concurrency=1 \
  test/quickbooks.e2e.test.mjs test/rota-prepare.e2e.test.mjs test/rota-feature-loading.e2e.test.mjs \
  test/rota-prepare-published.e2e.test.mjs test/rota-occurrences.e2e.test.mjs test/rota-fortnight.e2e.test.mjs \
  test/rota-week-review.e2e.test.mjs test/rota.e2e.test.mjs test/rota-identity.e2e.test.mjs test/payroll-export.e2e.test.mjs
