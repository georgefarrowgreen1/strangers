import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const current = 'a479a5e0727e75b7b460';
const retained = 'b90928479c249ff987d1';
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
const historyFeature = '/admin/quickbooks-history.js';
const receiptsRead = '/api/admin/wholesale/quickbooks/receipts';
const receiptReads = [
  receiptsRead,
  receiptsRead + '?status=unapplied',
  receiptsRead + '?scope=internal',
  receiptsRead + '/export.csv?status=applied',
  receiptsRead + '/0?env=sandbox&realmId=0',
  '/api/admin/wholesale/quickbooks/history?environment=production',
  '/api/admin/wholesale/quickbooks/exports/0/review?environment=sandbox&realmId=0&remoteId=0',
];
const version = (fingerprint, path) => `/_releases/${fingerprint}${path}`;
const reviewed = [
  { origin: admin, path: '/admin/admin.js',
    currentLink: '1f7af4fbefc88f62d04d', currentDigest: 'ced6a563d10c8ed3c66307ad0acf13dd710e313b8afbce5c8e531c7d94431832',
    retainedLink: '1f7af4fbefc88f62d04d', retainedDigest: 'ced6a563d10c8ed3c66307ad0acf13dd710e313b8afbce5c8e531c7d94431832',
  },
  { origin: admin, path: '/admin/wholesale.js',
    currentDigest: 'b4d375022102a47f63b9ed0230b0c4acf8c2ea98c9a81c1b3c3463b82ddc4806',
    retainedDigest: 'b4d375022102a47f63b9ed0230b0c4acf8c2ea98c9a81c1b3c3463b82ddc4806',
  },
  { origin: admin, path: '/admin/wholesale-invoice-workspace.js',
    currentDigest: '88ee34074f28a1d53a323254a1ebc1240ae16acf69e629e9362a44684d210e25',
    retainedDigest: '88ee34074f28a1d53a323254a1ebc1240ae16acf69e629e9362a44684d210e25',
  },
  { origin: admin, path: '/admin/wholesale-invoices.js',
    currentDigest: '5c1c77d2160af6cc58c908b07b2696019ef4d864235d3ab3f60a03fa4641a1aa',
    retainedDigest: '5c1c77d2160af6cc58c908b07b2696019ef4d864235d3ab3f60a03fa4641a1aa',
  },
  { origin: admin, path: '/admin/wholesale-invoices.css',
    currentLink: '348e22c8ecf0d75f1039', currentDigest: '64e003b1536111b7fc4077cc8dda9ccae342058783e79269e310685dda3b9de2',
    retainedLink: '348e22c8ecf0d75f1039', retainedDigest: '64e003b1536111b7fc4077cc8dda9ccae342058783e79269e310685dda3b9de2',
  },
  { origin: admin, path: '/admin/payment-hub-receipts.js',
    currentDigest: '870bda47329664abf01325500fb478945daf330cd1a63bfb3df5353036bcca94',
    retainedDigest: 'ad135b3e6354d1b43d203403c14c77a7e65cb97f26919f9b5a77985293bccc72',
  },
  { origin: admin, path: '/admin/quickbooks.js',
    currentDigest: 'dcdd67bb9d92e0ddcd770cadcb5b24785f691e636b76aa5dd794f5ea06fb44e4',
    retainedDigest: '5a10d7a5788c8a4bc5ad2701ec1b021bff8b72af765f49d18948751c5c90d28d',
  },
  { origin: admin, path: '/admin/quickbooks-history.js',
    currentDigest: 'cb3672b77135eef1ada2328b2143bae471e6f5749313e288ec43db752b8574f2',
    retainedDigest: '6801ec847775a3db5c48ea2032c9723919788bc4d4e78e79ad3df7afdbccce77',
  },
  { origin: admin, path: '/admin/payroll-review.css',
    currentLink: '7f84637266e02a0afcd0', currentDigest: '5b33b59f4fb7e253e5e9bf31437727bdd77d7519018cf92ae2ec02e8394de4a8',
    retainedLink: '7f84637266e02a0afcd0', retainedDigest: '5b33b59f4fb7e253e5e9bf31437727bdd77d7519018cf92ae2ec02e8394de4a8',
  },
  { origin: admin, path: '/admin/wholesale-insights.css',
    currentLink: 'bccad716ff9152b46452', currentDigest: 'ceb09b2a90ad3de94b4c8bb4f6fa0107ffb4cc5c2ece0982c8872092503da975',
    retainedLink: 'bccad716ff9152b46452', retainedDigest: 'ceb09b2a90ad3de94b4c8bb4f6fa0107ffb4cc5c2ece0982c8872092503da975',
  },
  { origin: admin, path: '/admin/wholesale-insights.js',
    currentDigest: '185fd27411c2212c37e24e3a1ae5b2d53358c839e1777294de8590e516ffc7b9',
    retainedDigest: '4bdd84c2913f2ab6f9aa047fb2303562e5e5b5d4d7f609c30adfb26cad4b7cce',
    currentRawDigest: 'd5b5a2e0cb22d0159e4dec669672537590a45834d8a7645d718d0d370ec39634',
    retainedRawDigest: 'd5b5a2e0cb22d0159e4dec669672537590a45834d8a7645d718d0d370ec39634',
  },
  { origin: admin, path: '/admin/wholesale-tabs.css',
    currentLink: '7b2ddc100fb00622ee24', currentDigest: '1618bef7e632d21a547aecf5d7168a015d8446e7c3c55814fc16cd279d9dec73',
    retainedLink: '7b2ddc100fb00622ee24', retainedDigest: '1618bef7e632d21a547aecf5d7168a015d8446e7c3c55814fc16cd279d9dec73',
  },
  { origin: admin, path: '/admin/wholesale-tabs.js',
    currentDigest: 'eb0a3a04c16a6e9a7df0552acf2756e231bebc637bf9fac35370cdfd48acc533',
    retainedDigest: 'eb0a3a04c16a6e9a7df0552acf2756e231bebc637bf9fac35370cdfd48acc533',
  },
  { origin: admin, path: '/shared/payroll-review.js',
    currentDigest: '93eb3a594ab67fcb8ce1006326249a0b9238d173c3432c68ce250dcdf55daa2c',
    retainedDigest: '93eb3a594ab67fcb8ce1006326249a0b9238d173c3432c68ce250dcdf55daa2c',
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
      get(pinnedAsset(historyFeature), origin, 404),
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
        for (const path of [workspace, feature, receiptsFeature, quickbooksFeature, historyFeature]) {
          assert.ok(html.includes(`src="${pinnedAsset(path)}"`), 'Admin script URL for ' + path + ' on ' + url);
        }
        assert.ok(html.includes(`<link rel="stylesheet" href="${pinnedAsset(stylesheet)}">`), 'Payment Hub stylesheet URL on ' + url);
        assert.ok(html.includes(`href="${pinnedAsset('/admin/payroll-review.css')}"`), "Admin asset URL for /admin/payroll-review.css on " + url);
        assert.ok(html.includes(`src="${pinnedAsset('/shared/payroll-review.js')}"`), "Admin asset URL for /shared/payroll-review.js on " + url);
        assert.ok(html.includes(`src="${pinnedAsset('/admin/wholesale-tabs.js')}"`), "Admin asset URL for /admin/wholesale-tabs.js on " + url);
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
