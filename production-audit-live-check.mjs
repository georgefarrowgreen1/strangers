import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const current = 'b77eeaaba2355a7900cc';
const retained = 'd25258800fe6f202fc22';
const trade = 'https://strangerscoffee.trade';
const admin = 'https://admin.staffstrangerscoffee.com';
const rota = 'https://rota.staffstrangerscoffee.com';
const retail = 'https://preview.staffstrangerscoffee.com';
const startup = '/admin/admin.js';
const workspace = '/admin/wholesale-invoice-workspace.js';
const feature = '/admin/wholesale-invoices.js';
const stylesheet = '/admin/wholesale-invoices.css';
const receiptsFeature = '/admin/payment-hub-receipts.js';
const quickbooksFeature = '/admin/quickbooks.js';
const receiptsRead = '/api/admin/wholesale/quickbooks/receipts';
const receiptReads = [
  receiptsRead,
  receiptsRead + '?scope=internal',
  receiptsRead + '/0?env=sandbox&realmId=0',
  '/api/admin/wholesale/quickbooks/exports/0/review?environment=sandbox&realmId=0&remoteId=0',
];
const version = (fingerprint, path) => `/_releases/${fingerprint}${path}`;
const reviewed = [
  { origin: admin, path: '/admin/admin.js',
    currentLink: '741d9e3300040efd68ca', currentDigest: 'df57217436c95dbd1a2129c3e28dd8f50089bb674b0e66ec2ccf6c90ffcbac12',
    retainedLink: 'ad20bfb3c1dbc7d0a087', retainedDigest: '197212dadc33b9af79838240863f819bd1a1f63685822b4b4151569c4cf89509',
  },
  { origin: admin, path: '/admin/wholesale.js',
    currentDigest: 'd7dac2d4656494298759dad7b467df088569178735b5e8a8196f9dcb483376b6',
    retainedDigest: '6ff9f3a9b547c39e3f5c25885cf55b92fc097b1c99e8be5e02bb5b88f24c92c2',
  },
  { origin: admin, path: '/admin/wholesale-invoice-workspace.js',
    currentDigest: '1f4674daea1e072799da2d782c5b2a5763450f643ca66913ff7c1eb2ab90d0c5',
    retainedDigest: '8da6df54e22f2145661bd176b7d000c69389ca7c707affc0914fa8d32c48067c',
  },
  { origin: admin, path: '/admin/wholesale-invoices.js',
    currentDigest: '52018b1735eafca102050975ac36b4b37f1dc62ee5d543938256d47171954b85',
    retainedDigest: '166b832677630e1e38f1e4ec03c60a342c34016d02e450550b8685ae6411a66a',
  },
  { origin: admin, path: '/admin/wholesale-invoices.css',
    currentLink: 'ab69cd33d623c6b70dee', currentDigest: '2620bda00028c28610148baf4829744a7803ad3831f49a1ae9413dfa1c691b17',
    retainedLink: '205b33d070cc1b0a332b', retainedDigest: '404ad7b80dc7f93cbb176214d08bde968e893ddf67d126c5bb30b685fc9c4a61',
  },
  { origin: admin, path: '/admin/payment-hub-receipts.js',
    currentDigest: '9c83dfa58fb30427f59bb3d10c63638edf8869fe344c23eacc5bc51ac0201a15',
    retainedDigest: 'f16eedd5bf468c6e18a4b6bc55c04e66321d945793bd59524e14e6a1f8161d95',
  },
  { origin: admin, path: '/admin/quickbooks.js',
    currentDigest: '5a10d7a5788c8a4bc5ad2701ec1b021bff8b72af765f49d18948751c5c90d28d',
    retainedDigest: '5a10d7a5788c8a4bc5ad2701ec1b021bff8b72af765f49d18948751c5c90d28d',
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
      get(pinnedAsset(quickbooksFeature), origin, 404),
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
        for (const path of [workspace, feature, receiptsFeature, quickbooksFeature]) {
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
