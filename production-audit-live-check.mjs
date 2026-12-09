import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const current = '8efc295b2573bf74841a';
const retained = 'e351233b6662b6b80fc0';
const trade = 'https://strangerscoffee.trade';
const admin = 'https://admin.staffstrangerscoffee.com';
const workspace = '/admin/wholesale-invoice-workspace.js';
const stylesheet = '/admin/wholesale-invoices.css';
const matches = '/api/admin/wholesale/invoicing/quickbooks-matches';
const version = (fingerprint, path) => `/_releases/${fingerprint}${path}`;
const currentStyle = 'cfe3286e67eb473b4f33';
const retainedStyle = 'd53ca2859e7ccd09b452';
const currentWorkspaceDigest = '68d90cc3e215912f00736a729a391901a84261ffa954800395b739cf434b36c4';
const currentStyleDigest = '317fd858ec69a23bc040cbb37756f0e7e583d30146f8538096eda802cb605d57';
const retainedWorkspaceDigest = '67a91f9ee93be4b172cf342c2b42aa9c6fe7e4fcfe875acbe24243c39286b473';
const retainedStyleDigest = 'b08991d766fe71297361a6b2c78ae2261750384a2e0fd9af94c3bde23660a90e';
const assets = [
  { path: workspace, digest: currentWorkspaceDigest, cache: /must-revalidate/ },
  { path: stylesheet, digest: currentStyleDigest, cache: /must-revalidate/ },
  { path: version(current, workspace), digest: currentWorkspaceDigest, cache: /immutable/ },
  { path: version(currentStyle, stylesheet), digest: currentStyleDigest, cache: /immutable/ },
  { path: version(retained, workspace), digest: retainedWorkspaceDigest, cache: /immutable/ },
  { path: version(retained, stylesheet), digest: retainedStyleDigest, cache: /immutable/ },
  { path: version(retainedStyle, stylesheet), digest: retainedStyleDigest, cache: /immutable/ },
];

function verifyPins(revision) {
  assert.match(revision ?? '', /^[a-f0-9]{40}$/, 'Pass the exact application SHA.');
  assert.match(current, /^[a-f0-9]{20}$/, 'Reviewed browser asset graph');
  assert.match(currentStyle, /^[a-f0-9]{20}$/, 'Reviewed invoice stylesheet fingerprint');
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
  assert.equal(manifest.byContent[workspace] ?? manifest.current, current, 'Invoice workspace module graph');
  assert.equal(manifest.byContent[stylesheet], currentStyle, 'Invoice stylesheet content fingerprint');
  assert.ok(manifest.files.includes(workspace), 'Built invoice workspace module');
  assert.ok(manifest.files.includes(stylesheet), 'Built invoice stylesheet');
  await Promise.all(assets.map(async ({ path, digest }) => {
    verifyBytes(path, await readFile(join(assetRoot, path.slice(1))), digest);
  }));
  console.log('Verified the exact package, invoice workspace module and stylesheet, and retained invoice assets.');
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
    get(matches, admin, 401, {
      type: /application\/json/, cache: /no-store/,
      async read(response, url) {
        const body = await response.json();
        assert.equal(body.code, 'unauthenticated', url);
        assert.deepEqual(Object.keys(body).sort(), ['code', 'message'], url);
      },
    }),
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
        assert.ok(html.includes(`<script type="application/x-sc-script" data-sc-module="WholesaleInvoiceWorkspace" data-sc-group="wh-invoices" src="${version(current, workspace)}"></script>`), 'Invoice workspace module URL on ' + url);
        assert.ok(html.includes(`<template data-sc-group="wh-invoices"><link rel="stylesheet" href="${version(currentStyle, stylesheet)}"></template>`), 'Invoice stylesheet URL on ' + url);
      },
    });
  } finally {
    await fixture.stop();
  }
  console.log('Verified public routes and the exact invoice module and stylesheet linked by the local Admin Worker.');
}

export async function verifyLiveRelease(revision, request = fetch) {
  verifyPins(revision);
  await verifyPublicAssets(revision, request);
  console.log('Verified the live release marker, signed-out access boundaries, and current and retained Admin invoice assets for ' + revision);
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
