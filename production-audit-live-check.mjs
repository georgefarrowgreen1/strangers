import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const current = '21beeeeb88df2d161bd6';
const retained = '69663aca35beb4e3660b';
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
  '/api/rota/open', '/api/rota/requests',
  '/api/rota/week/copy?from=2030-03-04&to=2030-03-11',
  '/api/rota/week/clear?week=2030-03-11',
  '/api/rota/week/publish?week=2030-03-11',
];
const adminReads = [
  '/api/admin/wholesale/invoicing/today',
  '/api/admin/wholesale/invoicing/quickbooks-matches',
  '/api/admin/wholesale/quickbooks/exports/0/recovery?environment=production',
];
const version = (fingerprint, path) => `/_releases/${fingerprint}${path}`;
const reviewed = [
  { origin: rota, path: rotaRoot,
    currentDigest: 'e16b8fb982667de996c57e42138eec71feb40955750d9b6b814f480ce2848c15',
    retainedDigest: 'e72a9b73feeac66ae4abf09bb3eec636e13175227ff7f2896a819773021f6831',
  },
  { origin: rota, path: planner,
    currentDigest: '58a6002c6cc5140661b2517432d05593d793369128139290a8e066b0b1fa234a',
    retainedDigest: 'b88fd40c41fccfa4422c8346b762a24c4bd6ed4820ea075b845eebe09fce3396',
  },
  { origin: rota, path: '/rota/prepare-week.js',
    currentDigest: '6dbbe46fd517cd54b58fe1d50126fe9746fefc1b059402bfe9909aef1d6d327f',
    retainedDigest: '6dbbe46fd517cd54b58fe1d50126fe9746fefc1b059402bfe9909aef1d6d327f',
  },
  { origin: rota, path: '/rota/move-impact.js',
    currentDigest: '1c26bc0ad2ad0d6c318698393c4944b43ecb861b6fd63344b3312a21c14742e1',
    retainedDigest: '10ccc1dc932cd772d4581da2a5596870f885ade11c474c3f7b46e100f6368720',
  },
  { origin: rota, path: '/rota/staffing.js',
    currentDigest: '8d15eafaf13946366a6d1cd0e50ee07af94d11f4ce12aacc5ecf695b07fdab2d',
    retainedDigest: 'cfbf76c87d3d9a2ee8edee378368a683d54a20109a69cb4fc5d6914d686fd19c',
  },
  { origin: rota, path: plannerStyle,
    currentLink: '967318866e884397988c', currentDigest: 'c2a9095a4a4dafa12d16d1d2f44edbd3d0f57905d86440bfc0952ac723da2cd0',
    retainedLink: '3359f1288a64ed57aa5b', retainedDigest: 'eb34160ffef8a337143bdeb781804c96f55aee8fdbd726488bb04adf5be12636',
  },
  { origin: rota, path: rotaStyle,
    currentLink: '4c4cd4d32f13fdcf9566', currentDigest: '3e1cd336c459412f1a8b16bbad641517b37889d42e725440719c261bf3001c98',
    retainedLink: 'b8cbc7b3cc401fb4fcef', retainedDigest: '6132c7571119415e08d16292b3643c3f80e69d38b57986afd209246e6079755a',
  },
  { origin: admin, path: startup,
    currentLink: '32a9a8dc2d03594a74d6', currentDigest: '8287b688bbda4a7da501f56cb126d1f84e98b53d1b494fa327a941eb32296ed3',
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
    { origin, path, digest: currentDigest, cache: /must-revalidate/ },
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
    assert.ok(manifest.files.includes(path), 'Built browser asset ' + path);
    assert.equal(manifest.byContent[path] ?? manifest.current, currentLink, 'Browser asset fingerprint ' + path);
  }
  await Promise.all(assets.map(async ({ path, digest }) => {
    verifyBytes(path, await readFile(join(assetRoot, path.slice(1))), digest);
  }));
  console.log('Verified the exact package and current and retained Staff Rota and Admin invoice assets.');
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
    ...assets.map(({ origin, path, digest, cache }) => get(path, origin, 200, {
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
  console.log('Verified public routes and the exact assets linked by the local Staff Rota and Admin pages.');
}

export async function verifyLiveRelease(revision, request = fetch) {
  verifyPins(revision);
  await verifyPublicAssets(revision, request);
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
