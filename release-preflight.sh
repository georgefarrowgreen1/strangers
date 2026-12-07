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
node --experimental-strip-types --no-warnings=ExperimentalWarning --test --test-concurrency=2 \
  test/holiday-accrual-math.test.mjs test/holiday-accrual.test.mjs test/rota-leave-api.test.mjs
node --test --test-concurrency=2 test/holiday-accrual.e2e.test.mjs test/rota-leave.e2e.test.mjs
node node_modules/wrangler/bin/wrangler.js deploy --dry-run
