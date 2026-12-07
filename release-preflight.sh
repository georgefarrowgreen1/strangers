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
node --experimental-strip-types --no-warnings=ExperimentalWarning --test test/wholesale-announcement.test.mjs
node --test --test-concurrency=1 test/wholesale-announcement.e2e.test.mjs test/admin-settings.e2e.test.mjs
node node_modules/wrangler/bin/wrangler.js deploy --dry-run
