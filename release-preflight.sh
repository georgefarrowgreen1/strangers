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
node --test test/diary-journal.test.mjs
node --test --test-name-pattern='History keeps the selected exception|Tick all journals offline' test/diary-audit-fixes.e2e.test.mjs
node --test --test-name-pattern='More and History count the same days|cleaning draft intact|new task keeps newer edits|refused task save leaves the active draft' test/diary-demand.e2e.test.mjs
node --test test/history.e2e.test.mjs
node --test --test-name-pattern='staff journey on the real page' test/e2e.test.mjs
node node_modules/wrangler/bin/wrangler.js deploy --dry-run
