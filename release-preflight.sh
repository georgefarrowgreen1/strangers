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
npm run test:retail-preview
node --experimental-strip-types --no-warnings=ExperimentalWarning --test test/quickbooks-matches.test.mjs
node --test --test-concurrency=2 \
  test/e2e.test.mjs \
  test/admin-activity-layout.e2e.test.mjs \
  test/admin-settings.e2e.test.mjs \
  test/admin-sheet-ownership.e2e.test.mjs \
  test/consumer-storefront.e2e.test.mjs \
  test/customers-navigation.e2e.test.mjs \
  test/diary-demand.e2e.test.mjs \
  test/diary-editors.e2e.test.mjs \
  test/diary-next-task.e2e.test.mjs \
  test/diary-plan-save.e2e.test.mjs \
  test/diary-prove-save.e2e.test.mjs \
  test/history.e2e.test.mjs \
  test/holiday-accrual.e2e.test.mjs \
  test/rota-leave.e2e.test.mjs \
  test/rota-sickness.e2e.test.mjs \
  test/staff-orders-write.e2e.test.mjs \
  test/staff-orders.e2e.test.mjs \
  test/toast-above-fab.e2e.test.mjs \
  test/wholesale-basket-collection.e2e.test.mjs \
  test/wholesale-customer-ui.e2e.test.mjs \
  test/wholesale-invoice-pagination.e2e.test.mjs \
  test/wholesale-locations.e2e.test.mjs \
  test/wholesale-multi-site.e2e.test.mjs \
  test/wholesale-minimum.e2e.test.mjs \
  test/wholesale-mobile-header.e2e.test.mjs \
  test/wholesale-order-pagination.e2e.test.mjs \
  test/wholesale-standing-changes.e2e.test.mjs
node node_modules/wrangler/bin/wrangler.js deploy --dry-run
