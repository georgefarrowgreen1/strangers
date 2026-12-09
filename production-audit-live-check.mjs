import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const current = 'b578a2e409f830969736';
const retained = 'db7ca5213c484cd54c75';
const trade = 'https://strangerscoffee.trade';
const admin = 'https://admin.staffstrangerscoffee.com';
const startup = '/admin/admin.js';
const workspace = '/admin/wholesale-invoice-workspace.js';
const feature = '/admin/wholesale-invoices.js';
const stylesheet = '/admin/wholesale-invoices.css';
const restrictedReads = [
  '/api/admin/wholesale/invoicing/today',
  '/api/admin/wholesale/invoicing/quickbooks-matches',
  '/api/admin/wholesale/quickbooks/exports/0/recovery?environment=production',
];
const version = (fingerprint, path) => `/_releases/${fingerprint}${path}`;
const currentStyle = '068fd49bb17cf5512cd1';
const retainedStyle = 'cfe3286e67eb473b4f33';
const currentStartup = '32a9a8dc2d03594a74d6';
const retainedStartup = 'c48be6b9a9cbad94282e';
const reviewed = [
  { path: startup, currentLink: currentStartup, retainedLink: retainedStartup,
    currentDigest: '8287b688bbda4a7da501f56cb126d1f84e98b53d1b494fa327a941eb32296ed3',
    retainedDigest: '9fc754cbe3d1f250cbfc27099b1c0fe8525a29e64473fce74ffd3cf4b173ad06' },
  { path: workspace,
    currentDigest: '2d54c957ed655969c569abb19e83d57e43b28e8b04b3d50f546b936c785cb7de',
    retainedDigest: '68d90cc3e215912f00736a729a391901a84261ffa954800395b739cf434b36c4' },
  { path: feature,
    currentDigest: '4a7422b7b6adab7b2e1a583d3c713898ce6c7989058ea70621d4d063f91e6f80',
    retainedDigest: '8204179ac1688a896e58992173051cf6e8498d40bc86c7317570b4323636dd70' },
  { path: stylesheet, currentLink: currentStyle, retainedLink: retainedStyle,
    currentDigest: '062defa88f70675df10bad075a2dcd327fddfbea5ebc52fdc787b9cd8569af68',
    retainedDigest: '317fd858ec69a23bc040cbb37756f0e7e583d30146f8538096eda802cb605d57' },
];
const assets = reviewed.flatMap(({ path, currentLink = current, retainedLink = retained, currentDigest, retainedDigest }) => [
  { path, digest: currentDigest, cache: /must-revalidate/ },
  { path: version(current, path), digest: currentDigest, cache: /immutable/ },
  { path: version(retained, path), digest: retainedDigest, cache: /immutable/ },
  ...(currentLink === current ? [] : [{ path: version(currentLink, path), digest: currentDigest, cache: /immutable/ }]),
  ...(retainedLink === retained ? [] : [{ path: version(retainedLink, path), digest: retainedDigest, cache: /immutable/ }]),
]);

function verifyPins(revision) {
  assert.match(revision ?? '', /^[a-f0-9]{40}$/, 'Pass the exact application SHA.');
  assert.match(current, /^[a-f0-9]{20}$/, 'Reviewed browser asset graph');
  assert.match(currentStyle, /^[a-f0-9]{20}$/, 'Reviewed invoice stylesheet fingerprint');
  assert.match(currentStartup, /^[a-f0-9]{20}$/, 'Reviewed Admin startup fingerprint');
  assert.notEqual(current, retained);
  assert.notEqual(currentStyle, retainedStyle);
  for (const { path, digest } of assets) assert.match(digest, /^[a-f0-9]{64}$/, `Reviewed digest for ${path}`);
}

function verifyBytes(path, bytes, digest) {
  assert.equal(createHash('sha256').update(bytes).digest('hex'), digest, `Asset digest for ${path}`);
}

async function verifyAssetPackage(assetRoot, revision) {
  verifyPins(revision);
  const manifest = JSON.parse(await readFile(join(assetRoot, '_releases/manifest.json'), 'utf8'));
  assert.equal(manifest.source, revision, 'Built asset manifest revision');
  assert.equal(manifest.current, current, 'Built browser asset graph');
  assert.equal(manifest.previous, retained, 'Previous browser asset graph');
  assert.ok(manifest.retained.includes(retained), 'Previous browser asset graph is retained');
  for (const { path, currentLink = current } of reviewed) {
    assert.ok(manifest.files.includes(path), 'Built invoice asset ' + path);
    assert.equal(manifest.byContent[path] ?? manifest.current, currentLink, 'Invoice asset fingerprint ' + path);
  }
  await Promise.all(assets.map(async ({ path, digest }) => {
    verifyBytes(path, await readFile(join(assetRoot, path.slice(1))), digest);
  }));
  console.log('Verified the exact package, current Admin startup and invoice assets, and retained assets.');
}

function makeGet(request) {
  return async (path, origin, status, { type, cache, location = null, headers, read } = {}) => {
    const url = new URL(path, origin);
    const response = await request(url, {
      method: 'GET', redirect: 'manual', cache: 'no-store', headers, signal: AbortSignal.timeout(15000),
    });
    try {
      assert.equal(response.status, status, url.href);
      if (type) assert.match(response.headers.get('content-type') ?? '', type, url.href);
      if (cache) assert.match(response.headers.get('cache-control') ?? '', cache, url.href);
      assert.match(response.headers.get('x-robots-tag') ?? '', /noindex/, url.href);
      assert.equal(response.headers.get('location'), location, url.href);
      assert.equal(response.headers.get('access-control-allow-origin'), null, url.href);
      assert.equal(response.headers.get('set-cookie'), null, url.href);
      await read?.(response, url.href);
    } finally {
      if (!response.bodyUsed) await response.body?.cancel();
    }
  };
}

function verifyPublicAssets(revision, request) {
  const get = makeGet(request);
  return Promise.all([
    get('/signin', trade, 200, {
      type: /text\/html/, cache: /no-store/,
      async read(response, url) {
        const html = await response.text();
        assert.ok(html.includes(`<meta name="sc-release" content="${revision}">`), 'Release marker on ' + url);
        assert.ok(html.includes(`<script src="${version(current, '/wholesale/signin.js')}" defer>`), 'Wholesale sign-in script on ' + url);
      },
    }),
    get('/', admin, 302, { location: '/signin', cache: /no-store/ }),
    ...restrictedReads.map(path => get(path, admin, 401, {
      type: /application\/json/, cache: /no-store/,
      async read(response, url) {
        const body = await response.json();
        assert.equal(body.code, 'unauthenticated', url);
        assert.deepEqual(Object.keys(body).sort(), ['code', 'message'], url);
      },
    })),
    ...assets.map(({ path, digest, cache }) => get(path, admin, 200, {
      type: path.endsWith('.css') ? /text\/css/ : /javascript/, cache,
      async read(response) {
        verifyBytes(path, Buffer.from(await response.arrayBuffer()), digest);
      },
    })),
  ]);
}

async function verifyFixture(appRoot, revision) {
  verifyPins(revision);
  const load = path => import(pathToFileURL(resolve(appRoot, path)).href);
  const [{ startEditorFixture }, { verifyPublicRoutes }] = await Promise.all([
    load('test/editor-integration-fixture.mjs'), load('scripts/production-smoke.mjs'),
  ]);
  const fixture = await startEditorFixture({ bindings: { ROTA_HOST: { type: 'text', value: 'rota.staffstrangerscoffee.com' } } });
  try {
    const request = (url, init) => {
      assert.equal(init.method ?? 'GET', 'GET', url.href);
      assert.equal(init.redirect, 'manual', url.href);
      return fixture.runtime.dispatchFetch(url.href, init);
    };
    await verifyPublicRoutes(revision, request);
    await verifyPublicAssets(revision, request);
    await makeGet(request)('/', admin, 200, {
      headers: { cookie: fixture.cookie }, type: /text\/html/, cache: /no-store/,
      async read(response, url) {
        const html = await response.text();
        assert.ok(html.includes(`<meta name="sc-release" content="${revision}">`), 'Release marker on ' + url);
        assert.ok(html.includes(`<script type="application/x-sc-script" data-sc-module="SCAdminStarted" data-sc-required src="${version(currentStartup, startup)}"></script>`), 'Admin startup module URL on ' + url);
        assert.ok(html.includes(`<script type="application/x-sc-script" data-sc-module="WholesaleInvoiceWorkspace" data-sc-group="wh-invoices" src="${version(current, workspace)}"></script>`), 'Invoice workspace module URL on ' + url);
        assert.ok(html.includes(`<script type="application/x-sc-script" data-sc-module="WholesaleInvoices" data-sc-needs="WholesaleQuickBooks WholesaleInvoiceWorkflows WholesaleInvoiceWorkspace" data-sc-group="wh-invoices" src="${version(current, feature)}"></script>`), 'Invoice feature module URL on ' + url);
        assert.ok(html.includes(`<template data-sc-group="wh-invoices"><link rel="stylesheet" href="${version(currentStyle, stylesheet)}"></template>`), 'Invoice stylesheet URL on ' + url);
      },
    });
  } finally {
    await fixture.stop();
  }
  console.log('Verified public routes and the exact startup and invoice assets linked by the local Admin Worker.');
}

export async function verifyLiveRelease(revision, request = fetch) {
  verifyPins(revision);
  await verifyPublicAssets(revision, request);
  console.log('Verified the live release marker, signed-out access boundaries, and current and retained Admin startup and invoice assets for ' + revision);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [mode, root, sha] = process.argv.slice(2);
  if (mode === '--package') {
    await verifyAssetPackage(root, sha);
  } else if (mode === '--fixture') {
    await verifyFixture(root, sha);
  } else {
    await verifyLiveRelease(mode);
  }
}
