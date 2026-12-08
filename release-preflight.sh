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
npm run typecheck
node --experimental-strip-types --no-warnings=ExperimentalWarning --test --test-concurrency=1 \
  test/wholesale-accounts.test.mjs test/wholesale-locations-api.test.mjs \
  test/wholesale-domain.test.mjs test/security-boundary.test.mjs
node --test --test-name-pattern='recover concurrent buyer account changes|reverting a phone edit supersedes a late account save' test/wholesale-locations.e2e.test.mjs
node node_modules/wrangler/bin/wrangler.js deploy --dry-run
