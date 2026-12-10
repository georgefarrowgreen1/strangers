import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const current = '3e3ad16ad5836cdcfe62';
const retained = '21beeeeb88df2d161bd6';
const trade = 'https://strangerscoffee.trade';
const admin = 'https://admin.staffstrangerscoffee.com';
const rota = 'https://rota.staffstrangerscoffee.com';
const retail = 'https://preview.staffstrangerscoffee.com';
const startup = '/admin/admin.js';
const workspace = '/admin/wholesale-invoice-workspace.js';
const feature = '/admin/wholesale-invoices.js';
const stylesheet = '/admin/wholesale-invoices.css';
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
  { origin: rota, path: rotaRoot,
    currentDigest: '1ba237df2462ba846af692f85320aa64d990b5d7fc9f0c469ad1a711829528ad',
    retainedDigest: 'e16b8fb982667de996c57e42138eec71feb40955750d9b6b814f480ce2848c15',
  },
  { origin: rota, path: planner,
    currentDigest: '062007d442f42ae9673958b7252f76852910b6e62b3fb46c80e1aaf0d3b72247',
    retainedDigest: '58a6002c6cc5140661b2517432d05593d793369128139290a8e066b0b1fa234a',
  },
  { origin: rota, path: '/rota/prepare-week.js',
    currentDigest: '43468556b96f7c5d87fc4ff84c0dc9e961433b566519cdcce9dd6681a2055b6c',
    retainedDigest: '6dbbe46fd517cd54b58fe1d50126fe9746fefc1b059402bfe9909aef1d6d327f',
  },
  { origin: rota, path: '/rota/fortnight.js',
    currentDigest: 'd304b818a56845f919c91b68e7e282f18d10a5c72452cda9ce139f069889bbf5',
  },
  { origin: rota, path: '/rota/move-impact.js',
    currentDigest: '1c26bc0ad2ad0d6c318698393c4944b43ecb861b6fd63344b3312a21c14742e1',
    retainedDigest: '1c26bc0ad2ad0d6c318698393c4944b43ecb861b6fd63344b3312a21c14742e1',
  },
  { origin: rota, path: '/rota/staffing.js',
    currentDigest: '8d15eafaf13946366a6d1cd0e50ee07af94d11f4ce12aacc5ecf695b07fdab2d',
    retainedDigest: '8d15eafaf13946366a6d1cd0e50ee07af94d11f4ce12aacc5ecf695b07fdab2d',
  },
  { origin: rota, path: plannerStyle,
    currentLink: '92a74bf1ffd5b6015bdf', currentDigest: '87dbb31ad6aeb7cb9dca98451e0c79308c904ed8305397717929e51e62af492c',
    retainedLink: '967318866e884397988c', retainedDigest: 'c2a9095a4a4dafa12d16d1d2f44edbd3d0f57905d86440bfc0952ac723da2cd0',
  },
  { origin: rota, path: rotaStyle,
    currentLink: '8084e9a1a584e83c3e7f', currentDigest: '709d78cddca1f85ec6be2d0a36bac9a6275f947186d9989fd9f42197e1523f43',
    retainedLink: '4c4cd4d32f13fdcf9566', retainedDigest: '3e1cd336c459412f1a8b16bbad641517b37889d42e725440719c261bf3001c98',
  },
  { origin: admin, path: startup,
    currentLink: 'a172992c06ca6340bf4e', currentDigest: '375544de89969cadf9305fff1c9eb056bfdf3fe4a64c2342f983f1aa5281facf',
    retainedLink: '32a9a8dc2d03594a74d6', retainedDigest: '8287b688bbda4a7da501f56cb126d1f84e98b53d1b494fa327a941eb32296ed3',
  },
  { origin: admin, path: workspace,
    currentDigest: '2d54c957ed655969c569abb19e83d57e43b28e8b04b3d50f546b936c785cb7de',
    retainedDigest: '2d54c957ed655969c569abb19e83d57e43b28e8b04b3d50f546b936c785cb7de',
  },
  { origin: admin, path: feature,
    currentDigest: '4a7422b7b6adab7b2e1a583d3c713898ce6c7989058ea70621d4d063f91e6f80',
    retainedDigest: '4a7422b7b6adab7b2e1a583d3c713898ce6c7989058ea70621d4d063f91e6f80',
  },
  { origin: admin, path: stylesheet,
    currentLink: '068fd49bb17cf5512cd1', currentDigest: '062defa88f70675df10bad075a2dcd327fddfbea5ebc52fdc787b9cd8569af68',
    retainedLink: '068fd49bb17cf5512cd1', retainedDigest: '062defa88f70675df10bad075a2dcd327fddfbea5ebc52fdc787b9cd8569af68',
  },
];
const assets = reviewed.flatMap(({ origin, path, currentLink = current, retainedLink = retained, currentDigest, retainedDigest }) => {
  const currentPaths = [...new Set([current, currentLink])].map(id => version(id, path));
  const retainedPaths = retainedDigest ? [...new Set([retained, retainedLink])].map(id => version(id, path)) : [];
  return [
    { origin, path, digest: currentDigest, previousDigest: retainedDigest, cache: /must-revalidate/ },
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
  for (const { path, currentLink, retainedLink, currentDigest, retainedDigest } of reviewed) {
    if (currentLink) assert.match(currentLink, /^[a-f0-9]{20}$/, 'Current fingerprint for ' + path);
    if (retainedLink) assert.match(retainedLink, /^[a-f0-9]{20}$/, 'Previous fingerprint for ' + path);
    assert.match(currentDigest, /^[a-f0-9]{64}$/, 'Current digest for ' + path);
    if (retainedDigest) assert.match(retainedDigest, /^[a-f0-9]{64}$/, 'Previous digest for ' + path);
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
  console.log('Verified the exact package and current and retained Staff Rota and Admin assets.');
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
    ...rotaReads.flatMap(path => [get(path, rota, 401, requiresSignIn), get(path, retail, 404)]),
    ...payrollReads.flatMap(path => [
      get(path, rota, 401, requiresSignIn), get(path, admin, 401, requiresSignIn),
      get(path, retail, 404), get(path, trade, 404),
    ]),
    get(pinnedAsset(startup), rota, 404),
    get(pinnedAsset(rotaRoot), admin, 404),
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
        assert.ok(html.includes(`<script type="application/x-sc-script" data-sc-module="WholesaleInvoiceWorkspace" data-sc-group="wh-invoices" src="${pinnedAsset(workspace)}"></script>`), 'Invoice workspace module URL on ' + url);
        assert.ok(html.includes(`<script type="application/x-sc-script" data-sc-module="WholesaleInvoices" data-sc-needs="WholesaleQuickBooks WholesaleInvoiceWorkflows WholesaleInvoiceWorkspace" data-sc-group="wh-invoices" src="${pinnedAsset(feature)}"></script>`), 'Invoice feature module URL on ' + url);
        assert.ok(html.includes(`<template data-sc-group="wh-invoices"><link rel="stylesheet" href="${pinnedAsset(stylesheet)}"></template>`), 'Invoice stylesheet URL on ' + url);
      },
    });
    await get('/', rota, 200, {
      headers: { cookie: fixture.cookie }, type: /text\/html/, cache: /no-store/,
      async read(response, url) {
        const html = await response.text();
        assert.ok(html.includes(`<meta name="sc-release" content="${revision}">`), 'Release marker on ' + url);
        assert.ok(html.includes(`<script src="${pinnedAsset(rotaRoot)}"></script>`), 'Staff Rota startup URL on ' + url);
        assert.ok(html.includes(`<link rel="stylesheet" href="${pinnedAsset(rotaStyle)}">`), 'Staff Rota stylesheet URL on ' + url);
        const plannerAssets = `<script type="module" src="${pinnedAsset(planner)}"></script><link rel="stylesheet" href="${pinnedAsset(plannerStyle)}">`;
        assert.ok(html.includes(`<template id="rota-planner-assets">${plannerAssets}</template>`), 'Staff Rota planner assets on ' + url);
      },
    });
  } finally {
    await fixture.stop();
  }
  console.log('Verified payroll route and host boundaries and exact assets linked by the local Staff Rota and Admin pages.');
}

export async function verifyLiveRelease(revision, request = fetch) {
  verifyPins(revision);
  await verifyPublicAssets(revision, request, {
    now: () => performance.now(), wait: pause, duration: 90_000, interval: 5_000,
  });
  console.log('Verified the live release marker, signed-out access boundaries, and current and retained Staff Rota and Admin invoice assets for ' + revision);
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
