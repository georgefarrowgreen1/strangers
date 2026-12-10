import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const current = '82c3759aefa85251105a';
const retained = '3e3ad16ad5836cdcfe62';
const trade = 'https://strangerscoffee.trade';
const admin = 'https://admin.staffstrangerscoffee.com';
const rota = 'https://rota.staffstrangerscoffee.com';
const retail = 'https://preview.staffstrangerscoffee.com';
const startup = '/admin/admin.js';
const workspace = '/admin/wholesale-invoice-workspace.js';
const feature = '/admin/wholesale-invoices.js';
const stylesheet = '/admin/wholesale-invoices.css';
const receiptsFeature = '/admin/payment-hub-receipts.js';
const payrollFeature = '/shared/payroll-review.js';
const payrollStylesheet = '/admin/payroll-review.css';
const dispatchFeature = '/shared/dispatch-queue.js';
const receiptsRead = '/api/admin/wholesale/quickbooks/receipts';
const rotaRoot = '/rota/rota.js';
const rotaStyle = '/rota/rota.css';
const planner = '/rota/planner.js';
const plannerStyle = '/rota/planner.css';
const rotaReads = [
  '/api/rota/week', '/api/rota/week/prepare', '/api/rota/week/planning-signals', '/api/rota/routines',
  '/api/rota/week/prepare?start=2030-03-11&source=published',
  '/api/rota/week/fortnight?start=2030-03-11',
  '/api/rota/open', '/api/rota/requests',
  '/api/rota/week/copy?from=2030-03-04&to=2030-03-11',
  '/api/rota/week/clear?week=2030-03-11',
  '/api/rota/week/publish?week=2030-03-11',
];
const payrollReads = [
  '/api/rota/hours?start=2030-10-07&format=csv',
  '/api/rota/hours?payWeek=2030-10-07',
  '/api/rota/hours?payWeek=2030-10-07&format=csv',
  '/api/rota/hours?payWeek=2030-10-07&format=shifts',
  '/api/rota/hours?month=2030-10',
  '/api/rota/hours?month=2030-10&format=csv',
  '/api/rota/hours?month=2030-10&format=shifts',
];
const adminReads = [
  '/api/admin/backups',
  '/api/admin/wholesale/invoicing/today',
  '/api/admin/wholesale/invoicing/quickbooks-matches',
  '/api/admin/wholesale/quickbooks/exports/0/recovery?environment=production',
];
const version = (fingerprint, path) => `/_releases/${fingerprint}${path}`;
const reviewed = [
  { origin: rota, path: '/rota/rota.js',
    currentDigest: '4345d0492c454f487de6c0aa70dc8d9618aad98b4139661c177e6c5ac6f18b18',
    retainedDigest: '1ba237df2462ba846af692f85320aa64d990b5d7fc9f0c469ad1a711829528ad',
  },
  { origin: rota, path: '/rota/planner.js',
    currentDigest: '062007d442f42ae9673958b7252f76852910b6e62b3fb46c80e1aaf0d3b72247',
    retainedDigest: '062007d442f42ae9673958b7252f76852910b6e62b3fb46c80e1aaf0d3b72247',
  },
  { origin: rota, path: '/rota/prepare-week.js',
    currentDigest: '43468556b96f7c5d87fc4ff84c0dc9e961433b566519cdcce9dd6681a2055b6c',
    retainedDigest: '43468556b96f7c5d87fc4ff84c0dc9e961433b566519cdcce9dd6681a2055b6c',
  },
  { origin: rota, path: '/rota/fortnight.js',
    currentDigest: 'd304b818a56845f919c91b68e7e282f18d10a5c72452cda9ce139f069889bbf5',
    retainedDigest: 'd304b818a56845f919c91b68e7e282f18d10a5c72452cda9ce139f069889bbf5',
  },
  { origin: rota, path: '/rota/move-impact.js',
    currentDigest: '1c26bc0ad2ad0d6c318698393c4944b43ecb861b6fd63344b3312a21c14742e1',
    retainedDigest: '1c26bc0ad2ad0d6c318698393c4944b43ecb861b6fd63344b3312a21c14742e1',
  },
  { origin: rota, path: '/rota/staffing.js',
    currentDigest: '8d15eafaf13946366a6d1cd0e50ee07af94d11f4ce12aacc5ecf695b07fdab2d',
    retainedDigest: '8d15eafaf13946366a6d1cd0e50ee07af94d11f4ce12aacc5ecf695b07fdab2d',
  },
  { origin: rota, path: '/rota/planner.css',
    currentLink: '92a74bf1ffd5b6015bdf', currentDigest: '87dbb31ad6aeb7cb9dca98451e0c79308c904ed8305397717929e51e62af492c',
    retainedLink: '92a74bf1ffd5b6015bdf', retainedDigest: '87dbb31ad6aeb7cb9dca98451e0c79308c904ed8305397717929e51e62af492c',
  },
  { origin: rota, path: '/rota/rota.css',
    currentLink: '8084e9a1a584e83c3e7f', currentDigest: '709d78cddca1f85ec6be2d0a36bac9a6275f947186d9989fd9f42197e1523f43',
    retainedLink: '8084e9a1a584e83c3e7f', retainedDigest: '709d78cddca1f85ec6be2d0a36bac9a6275f947186d9989fd9f42197e1523f43',
  },
  { origin: admin, path: '/admin/admin.js',
    currentLink: 'da190eb213c9690a2f8e', currentDigest: 'f638aecc09cc6c4d03dd4e612a95641b8963dd868cecd44e03d371e03f61114c',
    retainedLink: 'a172992c06ca6340bf4e', retainedDigest: '375544de89969cadf9305fff1c9eb056bfdf3fe4a64c2342f983f1aa5281facf',
  },
  { origin: admin, path: '/admin/wholesale.js',
    currentDigest: '95f12c7ac6a3e8aa36a2353852f7d945491e90c9afecc64464518f8c1e0963c4',
    retainedDigest: 'f4cb38036d57116110065f18c4f9c8034ffd9fb59a8e675a1cd374df2815852a',
  },
  { origin: admin, path: '/admin/wholesale-invoice-workspace.js',
    currentDigest: '3c710a2ad191e643fc8dbf7541b2df9420f828e1a61ef2d029b239a89a6ffd2a',
    retainedDigest: '2d54c957ed655969c569abb19e83d57e43b28e8b04b3d50f546b936c785cb7de',
  },
  { origin: admin, path: '/admin/wholesale-invoices.js',
    currentDigest: 'c2869cf9e7feeedcd8d616831b244ac1068943251421165dc7f8709ff308cbbe',
    retainedDigest: '4a7422b7b6adab7b2e1a583d3c713898ce6c7989058ea70621d4d063f91e6f80',
  },
  { origin: admin, path: '/admin/wholesale-invoices.css',
    currentLink: '56482965dba727b0e55e', currentDigest: 'ec7212a6a718213fd1ec9e969dc33de12aa7d9696fec2ee32d0531dc790fd6cd',
    retainedLink: '068fd49bb17cf5512cd1', retainedDigest: '062defa88f70675df10bad075a2dcd327fddfbea5ebc52fdc787b9cd8569af68',
  },
  { origin: admin, path: '/admin/payment-hub-receipts.js',
    currentDigest: 'bc2aaa56d6a7be7aa2cd2f1ac8c7e9793af12eca44c4052a789a62c74fafcacc',
  },
  { origin: admin, path: '/shared/payroll-review.js',
    currentDigest: '8a34abd623c7eb825928b44bf612565d45953a7885a6733c50ce400a3b1b4032',
  },
  { origin: admin, path: '/shared/dispatch-queue.js',
    currentDigest: '67869ba64ef3d8856b38df16fc2a12ca341a16bd8948c3df331f34588654875d',
    retainedDigest: 'b8f2d0ccabc75f5cbafaa7f19b59e451f46b84c9c50d3304bc82cc56678436d4',
  },
  { origin: admin, path: '/admin/payroll-review.css',
    currentLink: 'ad29113404bd0a713b16', currentDigest: '5566adf11f7af4d116cad7c6997eb44464e7c3f393369fefb00c7fc03fea3634',
  },
  { origin: admin, path: '/admin/quickbooks.js',
    currentDigest: '5e6a736990418e249cfa4e8e29bd4c5da6eaafa8888663e05a7a70362da2aef4',
    retainedDigest: '7ef880578c8d3f448f3552da9acf866dca0b48067a63cf2762082e73868b8809',
  },
  { origin: admin, path: '/admin/wholesale-insights.js',
    currentDigest: 'e7ff7b68c79adb5eb9c4d142cb63dc2647352517f2cc892991e1a250efbce548',
    currentRawDigest: '977252bc21f9b2b8977acde49b4342de9fc842443d1a4d46acdf057b6e2ef9e5',
    retainedDigest: '052638a85fe7be6c57fc21d326efa2252fcd662bd3db5a714315aab474ce42e2',
    retainedRawDigest: '6c3e8ac128cec666daed4e89f838250a7355d4703f4194518449a3ea5f6d9b03',
  },
  { origin: admin, path: '/admin/crm-account.js',
    currentDigest: 'd9d1e7988489e8a0bcdd22809c6ed2a100347f920507c8d5a8625c732607f10f',
    retainedDigest: 'd6934fc5a96d6a5187f67d64178604373585825414b2845271db1640da51fc7d',
  },
  { origin: admin, path: '/admin/crm-account-billing.js',
    currentDigest: 'b4fb6b4d413ebcc6b201fcfe91c990abba958962e5f3c6d4bdda2dbbc36b07d5',
    retainedDigest: '0edb32fc9736a37ca566a029b3b3692fc65822a467dd510041c5a1ab6c60654f',
  },
  { origin: admin, path: '/admin/crm-account-coffee.js',
    currentDigest: '4b27df78827b9dfd8ecd8b6361252147cde03ecb312e04790696619151af37bf',
    retainedDigest: 'eeb1b9e35d3ec8250f6cba204d59219a8d53eca81efbf3732132a0de65b9832b',
  },
  { origin: admin, path: '/admin/overview.js',
    currentDigest: 'bcdab684df03cc0462998893e5ad28ab369384ae1ee69859ae5321331ee315be',
    retainedDigest: 'ca262303d499911818b369e95162cd0b5d737f1760bb398b4a62197b5cda361c',
  },
  { origin: admin, path: '/admin/quickbooks-history.js',
    currentDigest: '6801ec847775a3db5c48ea2032c9723919788bc4d4e78e79ad3df7afdbccce77',
    retainedDigest: '510be57a5ecac1dac15a3e1119e3df051dc3b46cdd335147be7234c59660d3d3',
  },
  { origin: admin, path: '/admin/settings.js',
    currentDigest: 'c92f24b2cb12589b0d29f49824b0eba88343406cc475f1fdcb483b052d6e536d',
    retainedDigest: '8bc7eb4c3a3af91d1d7be7263bdbbd042f641ebb8e878bf79ccdc4114c77015b',
  },
  { origin: admin, path: '/admin/wholesale-tabs.js',
    currentDigest: '01abdf42b1ae79abf8f2123df15e198860f0a3cbb069a11fbc1edc42a6babc81',
    retainedDigest: 'fc28bd9e74179a9c5bc3234d0d0237495a6ff0cc933fc4d25b5f6616e3c96acb',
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
  console.log('Verified the exact package and current and retained Payment Hub, Staff Rota and Admin assets.');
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
    get('/', rota, 302, { location: '/signin', cache: /no-store/ }),
    ...adminReads.map(path => get(path, admin, 401, requiresSignIn)),
    get(receiptsRead, admin, 401, requiresSignIn),
    get(receiptsRead, retail, 404),
    get(receiptsRead, trade, 404),
    ...rotaReads.flatMap(path => [get(path, rota, 401, requiresSignIn), get(path, retail, 404)]),
    ...payrollReads.flatMap(path => [
      get(path, rota, 401, requiresSignIn), get(path, admin, 401, requiresSignIn),
      get(path, retail, 404), get(path, trade, 404),
    ]),
    get(pinnedAsset(startup), rota, 404),
    get(pinnedAsset(rotaRoot), admin, 404),
    ...[rota, retail, trade].map(origin => get(pinnedAsset(receiptsFeature), origin, 404)),
    ...[rota, retail, trade].map(origin => get(pinnedAsset(payrollStylesheet), origin, 404)),
    ...[retail, trade].map(origin => get(pinnedAsset(payrollFeature), origin, 404)),
    verifyPublicAsset(request, { ...assets.find(asset => asset.path === pinnedAsset(payrollFeature)), origin: rota }, liveRetry),
    get(pinnedAsset(startup), retail, 404),
    get(pinnedAsset(rotaRoot), trade, 404),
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
    const review = await fixture.runtime.dispatchFetch(new URL('/api/rota/shifts/preflight/routine-review', rota).href, {
      method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'skip' }),
    });
    assert.equal(review.status, 401, 'Signed-out routine change review');
    assert.match(review.headers.get('cache-control') ?? '', /no-store/);
    assert.equal(review.headers.get('set-cookie'), null);
    const reviewBody = await review.json();
    assert.equal(reviewBody.code, 'unauthenticated');
    assert.deepEqual(Object.keys(reviewBody).sort(), ['code', 'message']);
    for (const [origin, expectedStatus] of [[rota, 401], [admin, 401], [retail, 404], [trade, 404]]) {
      const url = new URL('/api/rota/hours/sign-off', origin).href;
      const response = await fixture.runtime.dispatchFetch(url, {
        method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/json', origin },
        body: JSON.stringify({ period: '2030-10' }),
      });
      assert.equal(response.status, expectedStatus, url);
      assert.equal(response.headers.get('set-cookie'), null, url);
      assert.equal(response.headers.get('content-disposition'), null, url);
      if (expectedStatus === 401) {
        assert.match(response.headers.get('cache-control') ?? '', /no-store/, url);
        const body = await response.json();
        assert.equal(body.code, 'unauthenticated', url);
        assert.deepEqual(Object.keys(body).sort(), ['code', 'message'], url);
      } else await response.body?.cancel();
    }
    const get = makeGet(request);
    await get('/', admin, 200, {
      headers: { cookie: fixture.cookie }, type: /text\/html/, cache: /no-store/,
      async read(response, url) {
        const html = await response.text();
        assert.ok(html.includes(`<meta name="sc-release" content="${revision}">`), 'Release marker on ' + url);
        assert.ok(html.includes(`<script type="application/x-sc-script" data-sc-module="SCAdminStarted" data-sc-required src="${pinnedAsset(startup)}"></script>`), 'Admin startup module URL on ' + url);
        for (const path of [workspace, feature, receiptsFeature, payrollFeature, dispatchFeature]) {
          assert.ok(html.includes(`src="${pinnedAsset(path)}"`), 'Admin script URL for ' + path + ' on ' + url);
        }
        for (const path of [stylesheet, payrollStylesheet]) {
          assert.ok(html.includes(`<link rel="stylesheet" href="${pinnedAsset(path)}">`), 'Payment Hub stylesheet URL for ' + path + ' on ' + url);
        }
      },
    });
    await get('/', rota, 200, {
      headers: { cookie: fixture.cookie }, type: /text\/html/, cache: /no-store/,
      async read(response, url) {
        const html = await response.text();
        assert.ok(html.includes(`<meta name="sc-release" content="${revision}">`), 'Release marker on ' + url);
        assert.ok(html.includes(`<script src="${pinnedAsset(rotaRoot)}"></script>`), 'Staff Rota startup URL on ' + url);
        assert.ok(html.includes(`<script src="${pinnedAsset(payrollFeature)}"></script>`), 'Payroll review script URL on ' + url);
        assert.ok(html.includes(`<link rel="stylesheet" href="${pinnedAsset(rotaStyle)}">`), 'Staff Rota stylesheet URL on ' + url);
        const plannerAssets = `<script type="module" src="${pinnedAsset(planner)}"></script><link rel="stylesheet" href="${pinnedAsset(plannerStyle)}">`;
        assert.ok(html.includes(`<template id="rota-planner-assets">${plannerAssets}</template>`), 'Staff Rota planner assets on ' + url);
      },
    });
  } finally {
    await fixture.stop();
  }
  console.log('Verified Payment Hub and payroll host boundaries and exact assets linked by the local Staff Rota and Admin pages.');
}

export async function verifyLiveRelease(revision, request = fetch) {
  verifyPins(revision);
  await verifyPublicAssets(revision, request, {
    now: () => performance.now(), wait: pause, duration: 90_000, interval: 5_000,
  });
  console.log('Verified the live release marker, signed-out access boundaries, and current and retained Payment Hub, Staff Rota and Admin assets for ' + revision);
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
