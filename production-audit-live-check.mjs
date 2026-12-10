import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const current = '2b1cf21045840ee728ce';
const retained = '24968a20e06531639e4a';
const trade = 'https://strangerscoffee.trade';
const admin = 'https://admin.staffstrangerscoffee.com';
const rota = 'https://rota.staffstrangerscoffee.com';
const retail = 'https://preview.staffstrangerscoffee.com';
const startup = '/admin/admin.js';
const workspace = '/admin/wholesale-invoice-workspace.js';
const feature = '/admin/wholesale-invoices.js';
const stylesheet = '/admin/wholesale-invoices.css';
const receiptsFeature = '/admin/payment-hub-receipts.js';
const receiptsRead = '/api/admin/wholesale/quickbooks/receipts';
const receiptReads = [receiptsRead, receiptsRead + '?scope=internal'];
const version = (fingerprint, path) => `/_releases/${fingerprint}${path}`;
const reviewed = [
  { origin: admin, path: '/admin/admin.js',
    currentLink: 'ad20bfb3c1dbc7d0a087', currentDigest: '197212dadc33b9af79838240863f819bd1a1f63685822b4b4151569c4cf89509',
    retainedLink: '6869051feadeb95158ef', retainedDigest: '73cf1fbbd3760885667235825c042de40e6252f4fb6b5b2b9f515b62886a6678',
  },
  { origin: admin, path: '/admin/wholesale-invoice-workspace.js',
    currentDigest: '8da6df54e22f2145661bd176b7d000c69389ca7c707affc0914fa8d32c48067c',
    retainedDigest: '3c710a2ad191e643fc8dbf7541b2df9420f828e1a61ef2d029b239a89a6ffd2a',
  },
  { origin: admin, path: '/admin/wholesale-invoices.js',
    currentDigest: '2e516e49ddd00ed04cd6bff1c6bc2087f45f409e695d56d46da7f2008165b9c4',
    retainedDigest: '8fd7d725898b6c8e54e9f9a3ea535cb7473373bef0c8af8a4785b5c1bdf91617',
  },
  { origin: admin, path: '/admin/wholesale-invoices.css',
    currentLink: '205b33d070cc1b0a332b', currentDigest: '404ad7b80dc7f93cbb176214d08bde968e893ddf67d126c5bb30b685fc9c4a61',
    retainedLink: '56482965dba727b0e55e', retainedDigest: 'ec7212a6a718213fd1ec9e969dc33de12aa7d9696fec2ee32d0531dc790fd6cd',
  },
  { origin: admin, path: '/admin/payment-hub-receipts.js',
    currentDigest: '10b8e53dfe7aeaa95a771f5973495aa173bc79316a4d3dee0de7de914e175238',
    retainedDigest: '5ab3e728475032c87f4323edbdcddef76c8500633a15ae49022d65a1875ec5c5',
  },
  { origin: admin, path: '/admin/wholesale.js',
    currentDigest: 'cd0c637ae93b9c06bd7900a9dcd362ded2617d381b7fcad2fec71255cade36d7',
    retainedDigest: '19bf3741bb113dde0b5e6443256103529ee1a8034780c265d7a14610556d6503',
  },
];
const assets = reviewed.flatMap(({ origin, path, currentLink = current, retainedLink = retained, currentDigest, retainedDigest,
  currentRawDigest = currentDigest, retainedRawDigest = retainedDigest }) => {
  const currentPaths = [...new Set([current, currentLink])].map(id => version(id, path));
  const retainedPaths = retainedDigest ? [...new Set([retained, retainedLink])].map(id => version(id, path)) : [];
  return [
    { origin, path, digest: currentRawDigest, previousDigest: retainedRawDigest, cache: /must-revalidate/ },
    ...currentPaths.map(path => ({ origin, path, digest: currentDigest, cache: /immutable/ })),
    ...retainedPaths.filter(path => !currentPaths.includes(path))
      .map(path => ({ origin, path, digest: retainedDigest, cache: /immutable/ })),
  ];
});

function pinnedAsset(path) {
  const entry = reviewed.find(asset => asset.path === path);
  return version(entry.currentLink ?? current, path);
}

function verifyPins(revision) {
  assert.match(revision ?? '', /^[a-f0-9]{40}$/, 'Pass the exact application SHA.');
  assert.match(current, /^[a-f0-9]{20}$/, 'Reviewed browser asset graph');
  assert.match(retained, /^[a-f0-9]{20}$/, 'Reviewed previous browser asset graph');
  assert.notEqual(current, retained);
  for (const { path, currentLink, retainedLink, currentDigest, retainedDigest, currentRawDigest, retainedRawDigest } of reviewed) {
    if (currentLink) assert.match(currentLink, /^[a-f0-9]{20}$/, 'Current fingerprint for ' + path);
    if (retainedLink) assert.match(retainedLink, /^[a-f0-9]{20}$/, 'Previous fingerprint for ' + path);
    assert.match(currentDigest, /^[a-f0-9]{64}$/, 'Current digest for ' + path);
    if (retainedDigest) assert.match(retainedDigest, /^[a-f0-9]{64}$/, 'Previous digest for ' + path);
    if (currentRawDigest) assert.match(currentRawDigest, /^[a-f0-9]{64}$/, 'Current unversioned digest for ' + path);
    if (retainedRawDigest) assert.match(retainedRawDigest, /^[a-f0-9]{64}$/, 'Previous unversioned digest for ' + path);
    if (currentLink && currentLink === retainedLink) assert.equal(currentDigest, retainedDigest, path);
  }
}

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

async function verifyAssetPackage(assetRoot, revision) {
  verifyPins(revision);
  const manifest = JSON.parse(await readFile(join(assetRoot, '_releases/manifest.json'), 'utf8'));
  assert.equal(manifest.source, revision, 'Built asset manifest revision');
  assert.equal(manifest.current, current, 'Built browser asset graph');
  assert.equal(manifest.previous, retained, 'Previous browser asset graph');
  assert.ok(manifest.retained.includes(retained), 'Previous browser asset graph is retained');
  for (const { path, currentLink = current } of reviewed) {
    assert.ok(manifest.files.includes(path), 'Built browser asset ' + path);
    assert.equal(manifest.byContent[path] ?? manifest.current, currentLink, 'Browser asset fingerprint ' + path);
  }
  await Promise.all(assets.map(async ({ path, digest }) => {
    assert.equal(sha256(await readFile(join(assetRoot, path.slice(1)))), digest, `Asset digest for ${path}`);
  }));
  console.log('Verified the exact package and current and retained Payment Hub assets.');
}

function makeGet(request) {
  return async (path, origin, status, { type, cache, location = null, headers, read, timeout = 15_000 } = {}) => {
    const url = new URL(path, origin);
    const response = await request(url, {
      method: 'GET', redirect: 'manual', cache: 'no-store', headers, signal: AbortSignal.timeout(timeout),
    });
    try {
      assert.equal(response.status, status, url.href);
      if (type) assert.match(response.headers.get('content-type') ?? '', type, url.href);
      if (cache) assert.match(response.headers.get('cache-control') ?? '', cache, url.href);
      assert.match(response.headers.get('x-robots-tag') ?? '', /noindex/, url.href);
      assert.equal(response.headers.get('location'), location, url.href);
      assert.equal(response.headers.get('access-control-allow-origin'), null, url.href);
      assert.equal(response.headers.get('set-cookie'), null, url.href);
      return await read?.(response, url.href);
    } finally {
      if (!response.bodyUsed) await response.body?.cancel();
    }
  };
}

export async function verifyPublicAsset(request, { origin, path, digest, previousDigest, cache }, liveRetry) {
  const get = makeGet(request);
  const options = {
    type: path.endsWith('.css') ? /text\/css/ : /javascript/, cache,
    async read(response) {
      return sha256(Buffer.from(await response.arrayBuffer()));
    },
  };
  const retry = previousDigest && !path.startsWith('/_releases/') ? liveRetry : null;
  const deadline = retry && retry.now() + retry.duration;
  let actual = await get(path, origin, 200, options);
  // During rollout an unversioned URL can briefly serve the exact bytes from the previous release.
  while (retry && actual === previousDigest && actual !== digest) {
    if (deadline - retry.now() <= retry.interval) break;
    await retry.wait(retry.interval);
    const remaining = Math.floor(deadline - retry.now());
    if (remaining <= 0) break;
    actual = await get(path, origin, 200, { ...options, timeout: Math.min(15_000, remaining) });
  }
  assert.equal(actual, digest, `Asset digest for ${path}`);
}

function verifyPublicAssets(revision, request, liveRetry) {
  const get = makeGet(request);
  const requiresSignIn = {
    type: /application\/json/, cache: /no-store/,
    async read(response, url) {
      const body = await response.json();
      assert.equal(body.code, 'unauthenticated', url);
      assert.deepEqual(Object.keys(body).sort(), ['code', 'message'], url);
    },
  };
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
    ...receiptReads.flatMap(path => [
      ...[admin, rota].map(origin => get(path, origin, 401, requiresSignIn)),
      ...[retail, trade].map(origin => get(path, origin, 404)),
    ]),
    ...[rota, retail, trade].flatMap(origin => [
      get(pinnedAsset(receiptsFeature), origin, 404),
      get(pinnedAsset(workspace), origin, 404),
      get(pinnedAsset(stylesheet), origin, 404),
    ]),
    ...assets.map(asset => verifyPublicAsset(request, asset, liveRetry)),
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
    const get = makeGet(request);
    await get('/', admin, 200, {
      headers: { cookie: fixture.cookie }, type: /text\/html/, cache: /no-store/,
      async read(response, url) {
        const html = await response.text();
        assert.ok(html.includes(`<meta name="sc-release" content="${revision}">`), 'Release marker on ' + url);
        assert.ok(html.includes(`<script type="application/x-sc-script" data-sc-module="SCAdminStarted" data-sc-required src="${pinnedAsset(startup)}"></script>`), 'Admin startup module URL on ' + url);
        for (const path of [workspace, feature, receiptsFeature]) {
          assert.ok(html.includes(`src="${pinnedAsset(path)}"`), 'Admin script URL for ' + path + ' on ' + url);
        }
        assert.ok(html.includes(`<link rel="stylesheet" href="${pinnedAsset(stylesheet)}">`), 'Payment Hub stylesheet URL on ' + url);
      },
    });
  } finally {
    await fixture.stop();
  }
  console.log('Verified Payment Hub host boundaries and exact assets linked by the local Admin page.');
}

export async function verifyLiveRelease(revision, request = fetch) {
  verifyPins(revision);
  await verifyPublicAssets(revision, request, {
    now: () => performance.now(), wait: pause, duration: 90_000, interval: 5_000,
  });
  console.log('Verified the live release marker, signed-out access boundaries, and current and retained Payment Hub assets for ' + revision);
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
