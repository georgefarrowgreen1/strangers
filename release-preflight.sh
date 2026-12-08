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
  test/branded-retail-package.test.mjs test/branded-retail.test.mjs
node --test --test-name-pattern='order status refresh keeps|older signed order refresh|signed receipt conceals private information|a hosted receipt opens|sending order support' \
  test/consumer-storefront.e2e.test.mjs
node node_modules/wrangler/bin/wrangler.js deploy --dry-run
