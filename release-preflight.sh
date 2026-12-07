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
node --test test/branded-retail-package.test.mjs
node --test --test-name-pattern='tasting flight|stock refresh|quick-view cart' test/consumer-storefront.e2e.test.mjs
node node_modules/wrangler/bin/wrangler.js deploy --dry-run
