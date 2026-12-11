import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const current = '54ebec4de778c119a2fb';
const retained = '153c4551d192b049e014';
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
    currentLink: '4105fbf4bf86da11c963', currentDigest: '7f6835caf2f168bf2d8fd6e746f0bf7e47ca78619c4219947c016267c5bff667',
    retainedLink: '741d9e3300040efd68ca', retainedDigest: 'df57217436c95dbd1a2129c3e28dd8f50089bb674b0e66ec2ccf6c90ffcbac12',
  },
  { origin: admin, path: '/admin/wholesale.js',
    currentDigest: 'b5875bbc295f763ed87e4aa48ff0695f2463b5a62e6c21ee1a385c9330193434',
    retainedDigest: '8d83dc1db809fe23f0952a3b1b8082c41b74760edd0fdb03db0ffec35a8d0d77',
  },
  { origin: admin, path: '/admin/wholesale-invoice-workspace.js',
    currentDigest: 'c1e81e2ce1ca266c3552ffbff50e377130264dabe1088a7a375ec181a8dc2319',
    retainedDigest: '6d9cbbfde44f69df0d36d0f7aad3fb4928aa8d2fc0eb3baa6eac855aa1c24322',
  },
  { origin: admin, path: '/admin/wholesale-invoices.js',
    currentDigest: '330dc53b0e542b0b5b33cc4e602ee677782c8c4276a9e9ea03ef3729af2d17bc',
    retainedDigest: 'f5e626553cf6c2554adf194ebd3d15148116c4bcc971cb10f69e08b16c53fc77',
  },
  { origin: admin, path: '/admin/wholesale-invoices.css',
    currentLink: '3387816c73783b8a85b0', currentDigest: '202cac233dc0e21e20fe276cd802b03acd29dfac37e5f9521a0d64ceb69004ca',
    retainedLink: 'e5f85e55ebd3ea1092e7', retainedDigest: '046f2de48b3619a2a69fe54cb5b9cb296bdce000e79a3d38e93d6d2320168e30',
  },
  { origin: admin, path: '/admin/payment-hub-receipts.js',
    currentDigest: 'a6407704edd4f99596be47e2d9af44430f094ef548d2fdcaa634cf4be917172f',
    retainedDigest: 'ca79f76887ec83aa7db207268476367437c8c458b18df37cc42340e285ac4409',
  },
  { origin: admin, path: '/admin/quickbooks.js',
    currentDigest: '5a10d7a5788c8a4bc5ad2701ec1b021bff8b72af765f49d18948751c5c90d28d',
    retainedDigest: '5a10d7a5788c8a4bc5ad2701ec1b021bff8b72af765f49d18948751c5c90d28d',
  },
  { origin: admin, path: '/admin/payroll-review.css',
    currentLink: '7f84637266e02a0afcd0', currentDigest: '5b33b59f4fb7e253e5e9bf31437727bdd77d7519018cf92ae2ec02e8394de4a8',
    retainedLink: 'ad29113404bd0a713b16', retainedDigest: '5566adf11f7af4d116cad7c6997eb44464e7c3f393369fefb00c7fc03fea3634',
  },
  { origin: admin, path: '/admin/wholesale-insights.css',
    currentLink: 'bccad716ff9152b46452', currentDigest: 'ceb09b2a90ad3de94b4c8bb4f6fa0107ffb4cc5c2ece0982c8872092503da975',
    retainedLink: 'bd4910698aa8f46f8500', retainedDigest: '44ac1ca48a6a214a4c65f69e2c38496f06a3d553ff21339f529c8a98ff6f51f7',
  },
  { origin: admin, path: '/admin/wholesale-insights.js',
    currentDigest: '9a753f92f492b56ac2b9f34693b9f7223e4f624cfd943d7adab32e13f1c53302',
    retainedDigest: '6d10aa65c15c13f22edbbd54ee452c9b0ef48dabda42ffe05f2b68a23facb9f3',
    currentRawDigest: 'd5b5a2e0cb22d0159e4dec669672537590a45834d8a7645d718d0d370ec39634',
    retainedRawDigest: '977252bc21f9b2b8977acde49b4342de9fc842443d1a4d46acdf057b6e2ef9e5',
  },
  { origin: admin, path: '/admin/wholesale-tabs.css',
    currentLink: '7b2ddc100fb00622ee24', currentDigest: '1618bef7e632d21a547aecf5d7168a015d8446e7c3c55814fc16cd279d9dec73',
    retainedLink: '23a5ead821be1461abb8', retainedDigest: '60302dd40571d664e5024d8cb244054f42456505f8dd478d8725acd28097f657',
  },
  { origin: admin, path: '/admin/wholesale-tabs.js',
    currentDigest: 'eb0a3a04c16a6e9a7df0552acf2756e231bebc637bf9fac35370cdfd48acc533',
    retainedDigest: '01abdf42b1ae79abf8f2123df15e198860f0a3cbb069a11fbc1edc42a6babc81',
  },
  { origin: admin, path: '/shared/payroll-review.js',
    currentDigest: '93eb3a594ab67fcb8ce1006326249a0b9238d173c3432c68ce250dcdf55daa2c',
    retainedDigest: '8a34abd623c7eb825928b44bf612565d45953a7885a6733c50ce400a3b1b4032',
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
