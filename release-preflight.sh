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
npm run build:retail-preview
npm run typecheck
node --experimental-strip-types --no-warnings=ExperimentalWarning --test --test-concurrency=1 \
  test/insights-math.test.mjs test/wholesale-insights.test.mjs
node --test --test-name-pattern='import QuickBooks history, confirm products' test/wholesale-insights.e2e.test.mjs
node node_modules/wrangler/bin/wrangler.js deploy --dry-run
