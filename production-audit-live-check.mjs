import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const current = '5d0f25611bf6586a88f7';
const retained = 'a479a5e0727e75b7b460';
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
    currentLink: 'c32d890b6309f94431b4', currentDigest: 'd96125ab6ca17a52e5ab5070ce1c43bd1741001c367afe40bba96a9d537e3f37',
    retainedLink: '1f7af4fbefc88f62d04d', retainedDigest: 'ced6a563d10c8ed3c66307ad0acf13dd710e313b8afbce5c8e531c7d94431832',
  },
  { origin: admin, path: '/admin/wholesale.js',
    currentDigest: '71ed351273d98b5f238e283b2e45f691f40bf4b02c1c4104dcf74c180c2a681d',
    retainedDigest: 'b4d375022102a47f63b9ed0230b0c4acf8c2ea98c9a81c1b3c3463b82ddc4806',
  },
  { origin: admin, path: '/admin/wholesale-invoice-workspace.js',
    currentDigest: '4a5a8b1302e28f042b3001b1fc9f10dc5a07bef26410ab4b0cb4d974258403eb',
    retainedDigest: '88ee34074f28a1d53a323254a1ebc1240ae16acf69e629e9362a44684d210e25',
  },
  { origin: admin, path: '/admin/wholesale-invoices.js',
    currentDigest: '53754cc8434c125b69e74bae55b0c38b41ac5f0536eb557546b600a703a5749c',
    retainedDigest: '5c1c77d2160af6cc58c908b07b2696019ef4d864235d3ab3f60a03fa4641a1aa',
  },
  { origin: admin, path: '/admin/wholesale-invoices.css',
    currentLink: 'ee910ef6605331e66e70', currentDigest: '3657c800d96ff482a0ffd39c4e86629732fe47dc2f96fa682ab0772d53efda7a',
    retainedLink: '348e22c8ecf0d75f1039', retainedDigest: '64e003b1536111b7fc4077cc8dda9ccae342058783e79269e310685dda3b9de2',
  },
  { origin: admin, path: '/admin/payment-hub-receipts.js',
    currentDigest: 'e605d3de61cd890f8833344333b75b691ac7dc47d6b40e3e1803fd054a9a7ad7',
    retainedDigest: '870bda47329664abf01325500fb478945daf330cd1a63bfb3df5353036bcca94',
  },
  { origin: admin, path: '/admin/quickbooks.js',
    currentDigest: 'ff3f59faf2137e6dbe55efa124b82d92e486befcf2c1907950da03d68b439aa8',
    retainedDigest: 'dcdd67bb9d92e0ddcd770cadcb5b24785f691e636b76aa5dd794f5ea06fb44e4',
  },
  { origin: admin, path: '/admin/quickbooks-history.js',
    currentDigest: '8f429a42d2a464e45daa2fb9c54f2db0707fc20a01c6e262132bd542a32a9376',
    retainedDigest: 'cb3672b77135eef1ada2328b2143bae471e6f5749313e288ec43db752b8574f2',
  },
  { origin: admin, path: '/admin/payroll-review.css',
    currentLink: '07915cfa7d5428fee0ad', currentDigest: '0a873b1a587c47c517cd6a15280761040bdaec6743bb5b22179df1dedaab27be',
    retainedLink: '7f84637266e02a0afcd0', retainedDigest: '5b33b59f4fb7e253e5e9bf31437727bdd77d7519018cf92ae2ec02e8394de4a8',
  },
  { origin: admin, path: '/admin/wholesale-insights.css',
    currentLink: '6346b5b02a5341bd4395', currentDigest: 'd9b0beda6a90d5380c1d50c291f38a5459e3b73c03e1778c316d55c2288c56c9',
    retainedLink: 'bccad716ff9152b46452', retainedDigest: 'ceb09b2a90ad3de94b4c8bb4f6fa0107ffb4cc5c2ece0982c8872092503da975',
  },
  { origin: admin, path: '/admin/wholesale-insights.js',
    currentDigest: '255697e480dc3e2cb8cab4419bd9e98c118ffc7e13c05194b8c2787f1406ff42',
    retainedDigest: '185fd27411c2212c37e24e3a1ae5b2d53358c839e1777294de8590e516ffc7b9',
    currentRawDigest: '0471168d492c9b6dc789f66f34d109f9fef86840e9856df2da467b13e15c0a2e',
    retainedRawDigest: 'd5b5a2e0cb22d0159e4dec669672537590a45834d8a7645d718d0d370ec39634',
  },
  { origin: admin, path: '/admin/wholesale-tabs.css',
    currentLink: '7b2ddc100fb00622ee24', currentDigest: '1618bef7e632d21a547aecf5d7168a015d8446e7c3c55814fc16cd279d9dec73',
    retainedLink: '7b2ddc100fb00622ee24', retainedDigest: '1618bef7e632d21a547aecf5d7168a015d8446e7c3c55814fc16cd279d9dec73',
  },
  { origin: admin, path: '/admin/wholesale-tabs.js',
    currentDigest: 'a9016857700ea5bdc8f6ddd198ac2199d25ada9bf4fc0a5d8a186c9fa32a1e25',
    retainedDigest: 'eb0a3a04c16a6e9a7df0552acf2756e231bebc637bf9fac35370cdfd48acc533',
  },
  { origin: admin, path: '/shared/payroll-review.js',
    currentDigest: '93eb3a594ab67fcb8ce1006326249a0b9238d173c3432c68ce250dcdf55daa2c',
    retainedDigest: '93eb3a594ab67fcb8ce1006326249a0b9238d173c3432c68ce250dcdf55daa2c',
  },
  { origin: admin, path: '/admin/crm-account-billing.js',
    currentDigest: '6a303c62a5cc9f4fdc944e1ff9cffa1f47b7eb638922c5f6236a5959a00658b5',
    retainedDigest: 'b4fb6b4d413ebcc6b201fcfe91c990abba958962e5f3c6d4bdda2dbbc36b07d5',
  },
  { origin: admin, path: '/admin/payment-hub-allocation.js',
    currentDigest: '69a451a5d0b320daeec637eb3e8c516dccb4074d60bd5c631ef598f4f722a6d1',
  },
  { origin: admin, path: '/admin/quickbooks-history-checks.js',
    currentDigest: '9879780e2849f8525281a1654df83fcb677bcf6874fee26990c5cebcfbf46c74',
    retainedDigest: '5eb16f4d80b8fd4c01e8befa28e07d0cc70bd0e1929e1c2cc61de0044768df87',
  },
  { origin: admin, path: '/admin/wholesale-invoice-workflows.js',
    currentDigest: '18e05cf62c75872ca37b602f07053b2d8d2e7e3e8da04729f29d483c6fa6a8dd',
    retainedDigest: 'd819287d209908d1a285da71b9b0b8bc414c66baa1f052fd2951abcc1ae5f576',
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
        for (const path of [workspace, feature, '/admin/payment-hub-allocation.js', receiptsFeature, quickbooksFeature, historyFeature]) {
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
