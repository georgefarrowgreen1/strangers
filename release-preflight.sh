#!/usr/bin/env bash
set -euo pipefail

stage() {
  printf '\nSTRANGERS_PREFLIGHT_STAGE %s\n' "$1"
}

stage source
mkdir /tmp/app
cd /tmp/app
git init -q
tar -xf /tmp/base-assets.tar
git add -f public
git -c user.name=Preflight -c user.email=preflight@example.invalid commit -qm 'Reviewed production assets'
rm -r public
tar -xf /tmp/source.tar
git add -f .
stage dependencies
npm ci --no-audit --no-fund
stage worker
STRANGERS_PRIOR_ASSETS_REF=HEAD WORKERS_CI=1 WORKERS_CI_BRANCH=main \
  node node_modules/wrangler/bin/wrangler.js deploy --dry-run
audit_args=()
if [[ "${REQUIRE_IDENTICAL_ASSETS:-0}" == 1 ]]; then
  audit_args+=(--require-identical-assets)
fi
stage audit
grep -Fq 'norwich-pouch-weight' public/consumer-preview/assets/norwich-shop.js
grep -Fq 'attr(data-net-weight)' public/consumer-preview/assets/norwich-shop.css
node /tmp/production-audit-live-check.mjs --package public "$WORKERS_CI_COMMIT_SHA" "${audit_args[@]}"
node /tmp/production-audit-live-check.mjs --fixture "$PWD" "$WORKERS_CI_COMMIT_SHA" "${audit_args[@]}"
stage typecheck
npm run typecheck
stage release-regressions
node --test test/branded-retail-package.test.mjs
update_cases=(
  'all consumer routes have editable content and the generated inventory matches the storefront'
  'scheduled QuickBooks recovery retries a transient error and reports a safe capacity category'
  'a standing recovery failure is recorded and the same cron still delivers queued notifications'
)
update_pattern=$(IFS='|'; printf '%s' "${update_cases[*]}")
# Match application CI's two API workers and cap independent browser files at two.
node --experimental-strip-types --no-warnings=ExperimentalWarning --test --test-concurrency=2 \
  --test-name-pattern="^(${update_pattern})$" \
  test/consumer-editor-model.test.mjs test/quickbooks-webhook-security.test.mjs test/production-audit-2026-11-16.test.mjs
stage services
node --experimental-strip-types --no-warnings=ExperimentalWarning --test --test-concurrency=1 test/payment-hub-held-invoices.test.mjs
node --experimental-strip-types --no-warnings=ExperimentalWarning --test --test-concurrency=1 test/security-boundary.test.mjs
node --experimental-strip-types --no-warnings=ExperimentalWarning --test --test-concurrency=1 \
  test/platform-{workers,telemetry}.test.mjs test/{admin-browser-assets,browser-asset-graphs,provider-workers}.test.mjs \
  test/{trade-shadow-report,retail-publication,consumer-products-gateway}.test.mjs
node --experimental-strip-types --no-warnings=ExperimentalWarning --test --test-concurrency=2 \
  test/royal-mail-{app-settings,consignment,delivery-attention,public-monitor,public-page,tracking-reconciliation}.test.mjs \
  test/wholesale-royal-mail.test.mjs
node --experimental-strip-types --no-warnings=ExperimentalWarning --test --test-concurrency=2 \
  test/production-smoke.test.mjs test/admin-audit-frontend.test.mjs test/production-guards.test.mjs \
  test/migration.test.mjs test/quickbooks-migration.test.mjs test/quickbooks-payment-register.test.mjs \
  test/quickbooks-payment-receipts.test.mjs test/quickbooks-payment-reservations.test.mjs \
  test/quickbooks-payment-import.test.mjs test/wholesale-payment-link-search.test.mjs \
  test/quickbooks-allocation-shadow.test.mjs test/quickbooks-audit-fixes.test.mjs \
  test/quickbooks-history-routing.test.mjs test/quickbooks-history-scheduler.test.mjs \
  test/quickbooks-history-feed.test.mjs test/crm-account-billing.test.mjs test/admin-search-{commerce,core,finance}.test.mjs test/site-assets.test.mjs test/consumer-editor-ssr.test.mjs \
  test/checkout-diagnostics.test.mjs test/request-lifetime.test.mjs test/admin-overview.test.mjs
stage crm-services
node --experimental-strip-types --no-warnings=ExperimentalWarning --test --test-concurrency=2 test/admin-insight-boundaries.test.mjs test/admin-reliability-intelligence.test.mjs
node --experimental-strip-types --no-warnings=ExperimentalWarning --test --test-concurrency=2 \
  test/crm.test.mjs test/crm-{account-coffee,account-directory,account-support,campaigns,delivery,followups,messages,triggers}.test.mjs \
  integrations/crm-messaging/test/{bridge,fcm}.test.mjs
stage rota-services
node --experimental-strip-types --no-warnings=ExperimentalWarning --test --test-concurrency=2 \
  test/rota.test.mjs test/rota-staffing.test.mjs test/rota-planning-signals.test.mjs \
  test/rota-occurrences.test.mjs test/rota-prepare.test.mjs test/rota-week-review.test.mjs \
  test/rota-staffing-plan.test.mjs test/scheduled-job-health.test.mjs test/insights-planning.test.mjs
stage browser-setup
npm install --no-save --no-audit --no-fund playwright@1.63.0
stage crm-browser
INTELLIGENCE_PACKAGE="$PWD/public" node --test test/admin-reliability-intelligence.e2e.test.mjs
node --test --test-concurrency=2 test/crm-*.e2e.test.mjs test/customers-navigation.e2e.test.mjs
stage payment-browser
node --test --test-name-pattern='^Admin Overview opens' test/auto-invoicing.e2e.test.mjs
node --test --test-concurrency=2 \
  test/payment-hub*.e2e.test.mjs test/quickbooks-history-insights.e2e.test.mjs
stage workspace-browser
node --test --test-concurrency=1 test/platform-browser.lab.mjs \
  test/admin-retail-publication.e2e.test.mjs test/retail-publication.e2e.test.mjs
node --test --test-concurrency=2 test/today.e2e.test.mjs test/diary-editors.e2e.test.mjs
node --test --test-concurrency=2 \
  --test-name-pattern='^slow Trade Account opening respects newer views and drafts on (phone|desktop)$' \
  test/wholesale-customer-ui.e2e.test.mjs
node --test --test-concurrency=2 \
  test/admin-search-navigation.e2e.test.mjs test/admin-activity-layout.e2e.test.mjs test/admin-settings.e2e.test.mjs test/workspace-controls.e2e.test.mjs \
  test/admin-hide-figures.e2e.test.mjs test/consumer-collection.e2e.test.mjs \
  test/consumer-editor-responsive.e2e.test.mjs test/consumer-storefront.e2e.test.mjs \
  test/consumer-shopping-preferences.e2e.test.mjs test/consumer-product-experience.e2e.test.mjs \
  test/consumer-checkout-recovery.e2e.test.mjs \
  test/editor-integration.e2e.test.mjs test/diary-note-draft.e2e.test.mjs \
  test/iphone-workspace.e2e.test.mjs test/staff-workspace-layout.e2e.test.mjs test/wholesale-ux.e2e.test.mjs
stage rota-browser
node --test test/rota-identity.e2e.test.mjs
node --test --test-concurrency=2 \
  test/rota-edit-recovery.e2e.test.mjs test/rota-occurrences.e2e.test.mjs test/payroll-export.e2e.test.mjs
node --test --test-name-pattern='rota on a (phone|iPad): plan, fill, publish' test/rota.e2e.test.mjs
node --test --test-concurrency=2 \
  --test-name-pattern='the account dialog restores focus|Admin sickness Back|the Rota account menu|the day planner keeps short site names|Hours by month for payroll on a phone|Staff workspace navigation keeps local sections|Staff Wholesale dialogs|a pending shipping sheet|Orders & dispatch keeps all methods|a delayed wholesale password reset|^Staff and Admin share the destination and queue as an uncertain purchase is recovered and its label downloaded$' \
  test/admin-sheet-ownership.e2e.test.mjs test/rota-sickness.e2e.test.mjs test/rota.e2e.test.mjs \
  test/staff-orders.e2e.test.mjs test/staff-orders-write.e2e.test.mjs \
  test/wholesale-dispatch-queue.e2e.test.mjs test/wholesale-locations.e2e.test.mjs
stage resilience
release_cases=(
  'backups: admins make, list and download them; the daily job keeps 30'
  'a refused standing-order alert survives rollover and is sent once on the next scheduled retry'
  'standing-order recovery rolls back a successor if its Slack intent cannot be saved'
  'imported credits and refunds reduce net sales while preserving purchase dates, cadence and order counts'
  'quarter history skips a range that still includes today without moving earlier award dates'
  'an existing award still uses its original quarter and credit date for a month-end leave year'
  'two historical quarter starts with the same end cannot credit holiday twice'
)
release_pattern=$(IFS='|'; printf '%s' "${release_cases[*]}")
node --experimental-strip-types --no-warnings=ExperimentalWarning --test --test-concurrency=1 \
  --test-name-pattern="^(${release_pattern})$" \
  test/api.test.mjs test/wholesale-order-emails.test.mjs test/wholesale-slack-orders.test.mjs test/wholesale-insights.test.mjs \
  test/holiday-accrual-math.test.mjs test/holiday-accrual.test.mjs
stage accounting-export
node --experimental-strip-types --no-warnings=ExperimentalWarning --test \
  test/quickbooks-export-api.test.mjs
stage workflow-browser
node --test --test-concurrency=2 \
  test/royal-mail-{public-form,setup-checks,tracked-parcels}.e2e.test.mjs
node --test --test-concurrency=1 \
  --test-name-pattern='^(staff and Admin refresh the printed Parcelforce label through the public monitor|(staff|Admin) sees fresh saved scans after a failed tracking check without refreshing again|Admin tracking pauses while hidden and drops a read after the user switches orders)$' \
  test/staff-orders-royal-mail.e2e.test.mjs
node --test --test-concurrency=2 \
  test/admin-system-health.e2e.test.mjs test/handover-compose.e2e.test.mjs \
  test/consumer-restock.e2e.test.mjs test/checkout-diagnostics.e2e.test.mjs \
  test/insights-planning.e2e.test.mjs test/wholesale-upcoming.e2e.test.mjs
ROTA_PREPARE_VERIFY_PACKAGED=1 node --test --test-concurrency=2 \
  --test-name-pattern='^(cover choices agree with London rest and use the preview.s contract when choices stack|staffing figures stay editable and preserve a recorded zero on desktop and phone|the next published shift carries only this shop.s unfinished handover and keeps the same checklist|Overview keeps urgent alerts and payment exceptions alongside empty or mixed approval queues|late dispatch opens the matching queue and a resolved signal disappears on refresh)$' \
  test/rota-prepare.e2e.test.mjs test/handover-checklist.e2e.test.mjs test/admin-overview.e2e.test.mjs
node --test \
  --test-name-pattern='^(a credit-only account shows its net adjustment and zero orders on desktop and phone|mixed sales and refunds show signed coffee amounts around zero without invalid shares)$' \
  test/wholesale-insights.e2e.test.mjs
