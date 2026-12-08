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
node --experimental-strip-types --no-warnings=ExperimentalWarning --test --test-concurrency=1 test/crm.test.mjs test/crm-campaigns.test.mjs test/migration.test.mjs test/quickbooks-migration.test.mjs
node --test --test-concurrency=1 test/customers-navigation.e2e.test.mjs
rota_cases='New shift at (390|1440)px|a late shift create at (390|1440)px|the Rota Day clash shortcut|A pointer press on the open-shift offer survives incoming suggestions'
node --test --test-concurrency=1 --test-name-pattern="$rota_cases" test/rota.e2e.test.mjs
node node_modules/wrangler/bin/wrangler.js deploy --dry-run
