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
node /tmp/production-audit-live-check.mjs --package public "$WORKERS_CI_COMMIT_SHA"
node /tmp/production-audit-live-check.mjs --fixture . "$WORKERS_CI_COMMIT_SHA"
npm run typecheck
node --experimental-strip-types --no-warnings=ExperimentalWarning --test --test-concurrency=1 \
  test/identity.test.mjs test/site-assets.test.mjs test/security-boundary.test.mjs
node --test --test-concurrency=1 \
  test/identity.e2e.test.mjs test/diary-audit-fixes.e2e.test.mjs test/consumer-editor-direct.e2e.test.mjs
node node_modules/wrangler/bin/wrangler.js deploy --dry-run
