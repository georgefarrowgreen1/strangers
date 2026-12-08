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
  test/migration.test.mjs test/rota.test.mjs
node --test --test-name-pattern='New shift|late shift create|edited recovery|narrow Rota section' test/rota.e2e.test.mjs
node node_modules/wrangler/bin/wrangler.js deploy --dry-run
