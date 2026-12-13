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
audit_args=()
if [[ "${REQUIRE_IDENTICAL_ASSETS:-0}" == 1 ]]; then
  audit_args+=(--require-identical-assets)
fi
node /tmp/production-audit-live-check.mjs --package public "$WORKERS_CI_COMMIT_SHA" "${audit_args[@]}"
node /tmp/production-audit-live-check.mjs --fixture "$PWD" "$WORKERS_CI_COMMIT_SHA" "${audit_args[@]}"
npm run typecheck
node --experimental-strip-types --no-warnings=ExperimentalWarning --test --test-concurrency=1 \
  test/production-smoke.test.mjs test/admin-audit-frontend.test.mjs test/production-guards.test.mjs \
  test/migration.test.mjs test/quickbooks-migration.test.mjs test/quickbooks-payment-register.test.mjs \
  test/quickbooks-payment-receipts.test.mjs test/quickbooks-payment-reservations.test.mjs \
  test/quickbooks-payment-import.test.mjs test/wholesale-payment-link-search.test.mjs \
  test/quickbooks-allocation-shadow.test.mjs test/quickbooks-audit-fixes.test.mjs \
  test/quickbooks-history-routing.test.mjs test/quickbooks-history-scheduler.test.mjs \
  test/quickbooks-history-feed.test.mjs test/crm-account-billing.test.mjs test/admin-search*.test.mjs test/site-assets.test.mjs
node --experimental-strip-types --no-warnings=ExperimentalWarning --test --test-concurrency=2 \
  test/rota.test.mjs test/rota-staffing.test.mjs test/rota-planning-signals.test.mjs \
  test/rota-occurrences.test.mjs test/rota-prepare.test.mjs test/rota-week-review.test.mjs
npm install --no-save --no-audit --no-fund playwright@1.63.0
node --test --test-concurrency=1 \
  test/payment-hub*.e2e.test.mjs test/quickbooks-history-insights.e2e.test.mjs
node --test --test-concurrency=2 \
  test/admin-activity-layout.e2e.test.mjs test/admin-settings.e2e.test.mjs test/workspace-controls.e2e.test.mjs \
  test/admin-hide-figures.e2e.test.mjs test/consumer-collection.e2e.test.mjs \
  test/consumer-editor-responsive.e2e.test.mjs test/consumer-storefront.e2e.test.mjs \
  test/consumer-shopping-preferences.e2e.test.mjs test/consumer-product-experience.e2e.test.mjs \
  test/consumer-checkout-recovery.e2e.test.mjs \
  test/editor-integration.e2e.test.mjs test/diary-note-draft.e2e.test.mjs \
  test/iphone-workspace.e2e.test.mjs test/staff-workspace-layout.e2e.test.mjs test/wholesale-ux.e2e.test.mjs
node --test --test-concurrency=2 \
  test/rota-edit-recovery.e2e.test.mjs test/rota-occurrences.e2e.test.mjs test/payroll-export.e2e.test.mjs
node --test --test-name-pattern='rota on a (phone|iPad): plan, fill, publish' test/rota.e2e.test.mjs
node --test --test-concurrency=2 \
  --test-name-pattern='the account dialog restores focus|Admin sickness Back|the Rota account menu|the day planner keeps short site names|Hours by month for payroll on a phone|Staff workspace navigation keeps local sections|Staff Wholesale dialogs|a pending shipping sheet|Orders & dispatch keeps all methods|a delayed wholesale password reset' \
  test/admin-sheet-ownership.e2e.test.mjs test/rota-sickness.e2e.test.mjs test/rota.e2e.test.mjs \
  test/staff-orders.e2e.test.mjs test/staff-orders-write.e2e.test.mjs \
  test/wholesale-dispatch-queue.e2e.test.mjs test/wholesale-locations.e2e.test.mjs
