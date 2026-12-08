import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const trade = 'https://strangerscoffee.trade';
const admin = 'https://admin.staffstrangerscoffee.com';
const graph = 'ec8ce33109e1d4c34823';
const previousGraph = '2d96824f09344b337d83';
const entry = '/wholesale/wholesale.js';
const core = '/shared/core.js';
const coreFingerprint = '2d0161dd967106d78217';
const immutable = (path, fingerprint) => `/_releases/${fingerprint}${path}`;
const editorScript = '/admin/consumer-editor.js';
const editorCss = '/admin/consumer-editor.css';
const editorCssFingerprint = 'c7fb333c2c3bc5c5881e';
const correctionReview = '/api/admin/wholesale/quickbooks/exports/1/correct-number';
const reviewedAssets = [
  { path: entry, fingerprint: graph, rawDigest: '212671915ca67feb81164ca08e552ee98b47d93ea3a9018b33b6424dd12f3a62', immutableDigest: '212671915ca67feb81164ca08e552ee98b47d93ea3a9018b33b6424dd12f3a62' },
  { path: core, fingerprint: coreFingerprint, rawDigest: '41d6107248e5aefffc716e026b1cb0baea32f958352187479a42164bd6738139', immutableDigest: '41d6107248e5aefffc716e026b1cb0baea32f958352187479a42164bd6738139' },
  { path: '/admin/quickbooks.js', origin: admin, fingerprint: graph, rawDigest: '7ef880578c8d3f448f3552da9acf866dca0b48067a63cf2762082e73868b8809', immutableDigest: '7ef880578c8d3f448f3552da9acf866dca0b48067a63cf2762082e73868b8809' },
  { path: '/admin/wholesale-invoices.js', origin: admin, fingerprint: graph, rawDigest: '8204179ac1688a896e58992173051cf6e8498d40bc86c7317570b4323636dd70', immutableDigest: '8204179ac1688a896e58992173051cf6e8498d40bc86c7317570b4323636dd70' },
  { path: '/admin/wholesale.js', origin: admin, fingerprint: graph, rawDigest: '177c8c9722aa24de6e848e7c1d234740f04fac577653206b70066410d3846df1', immutableDigest: '177c8c9722aa24de6e848e7c1d234740f04fac577653206b70066410d3846df1' },
  { path: editorScript, origin: admin, fingerprint: graph, rawDigest: '30965d272a50b5faef1e8ff466caad1ee29e1ce42f7dbaf922e9629975559b5a', immutableDigest: '30965d272a50b5faef1e8ff466caad1ee29e1ce42f7dbaf922e9629975559b5a' },
  { path: editorCss, origin: admin, fingerprint: editorCssFingerprint, rawDigest: '777b22443efb12a066b0e7e7638cf3f4f77e9fbaee0eee79ad52323da3b8a4ca', immutableDigest: '777b22443efb12a066b0e7e7638cf3f4f77e9fbaee0eee79ad52323da3b8a4ca' },
];
const retainedAssets = [
  { path: immutable(entry, previousGraph), digest: 'fa7587eed439306ec927d624f797140a1bd17ad7a4523d5c465a2f2aaa86ebf1' },
  { path: immutable(editorScript, previousGraph), origin: admin, digest: '658a191248a867413ab080e50af26b726733391e42da04e6390b463a21b5b1db' },
];
const assets = [
  ...reviewedAssets.flatMap(({ path, origin, fingerprint, rawDigest, immutableDigest }) => [
    { origin, path, digest: rawDigest, cache: /must-revalidate/ },
    { origin, path: immutable(path, fingerprint), digest: immutableDigest, cache: /immutable/ },
  ]),
  ...retainedAssets.map(asset => ({ ...asset, cache: /immutable/ })),
];

function verifyPins(revision) {
  assert.match(revision ?? '', /^[a-f0-9]{40}$/, 'Pass the application SHA.');
  for (const fingerprint of [graph, previousGraph, ...reviewedAssets.map(asset => asset.fingerprint)]) {
    assert.match(fingerprint, /^[a-f0-9]{20}$/, 'Use the reviewed browser asset fingerprints.');
  }
  for (const { path, digest } of assets) assert.match(digest, /^[a-f0-9]{64}$/, `Reviewed digest for ${path}`);
}

function verifyBytes(path, bytes, digest) {
  assert.equal(createHash('sha256').update(bytes).digest('hex'), digest, `Asset digest for ${path}`);
}

function verifyBuyerModule(html, expected, page) {
  const scripts = [...html.matchAll(/<script\b[^>]*\btype="module"[^>]*\bsrc="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(scripts.filter(src => src.endsWith(entry)), [expected], `Wholesale buyer module on ${page}`);
}

function verifySessionScript(html, expected, page) {
  assert.ok(html.includes(`<script src="${expected}"></script>`), 'Shared session script on ' + page);
}

async function verifyAssetPackage(assetRoot, revision) {
  verifyPins(revision);
  const manifest = JSON.parse(await readFile(join(assetRoot, '_releases/manifest.json'), 'utf8'));
  assert.equal(manifest.source, revision, 'Built asset manifest revision');
  assert.equal(manifest.current, graph, 'Built browser asset graph');
  assert.equal(manifest.previous, previousGraph, 'Previous browser asset graph');
  assert.ok(manifest.retained.includes(previousGraph), 'Retained Admin and Wholesale browser asset graph');
  for (const { path, fingerprint } of reviewedAssets) {
    assert.ok(manifest.files.includes(path), `Missing built asset ${path}`);
    assert.equal(manifest.byContent[path] ?? manifest.current, fingerprint, `Built fingerprint for ${path}`);
  }
  const html = await readFile(join(assetRoot, 'wholesale/index.html'), 'utf8');
  verifyBuyerModule(html, entry, '/wholesale/');
  verifySessionScript(html, core, '/wholesale/');
  await Promise.all(assets.map(async ({ path, digest }) => {
    verifyBytes(path, await readFile(join(assetRoot, path.slice(1))), digest);
  }));
  console.log('Verified the built and retained Wholesale and Admin assets for ' + revision);
}

function makeGet(request) {
  return async (path, status, { origin = trade, type, cache, location = null, headers, read } = {}) => {
    const url = new URL(path, origin);
    const response = await request(url, {
      method: 'GET', redirect: 'manual', cache: 'no-store', headers, signal: AbortSignal.timeout(15000),
    });
    try {
      assert.equal(response.status, status, url.href);
      if (type) assert.match(response.headers.get('content-type') ?? '', type, url.href);
      if (cache) assert.match(response.headers.get('cache-control') ?? '', cache, url.href);
      assert.match(response.headers.get('x-robots-tag') ?? '', /noindex/, url.href);
      assert.equal(response.headers.get('access-control-allow-origin'), null, url.href);
      assert.equal(response.headers.get('location'), location, url.href);
      assert.equal(response.headers.get('set-cookie'), null, url.href);
      await read?.(response, url.href);
    } finally {
      if (!response.bodyUsed) await response.body?.cancel();
    }
  };
}

function checkSignIn(get, revision) {
  return get('/signin', 200, {
    type: /text\/html/, cache: /no-store/,
    async read(response, url) {
      assert.equal(response.headers.get('referrer-policy'), 'no-referrer', url);
      const html = await response.text();
      assert.ok(html.includes(`<meta name="sc-release" content="${revision}">`), 'Release marker on ' + url);
      assert.ok(html.includes(`<script src="${immutable('/wholesale/signin.js', graph)}" defer>`), 'Wholesale sign-in script on ' + url);
      verifySessionScript(html, immutable(core, coreFingerprint), url);
    },
  });
}

function checkAsset(get, { origin, path, digest, cache }) {
  return get(path, 200, {
    origin, type: path.endsWith('.css') ? /text\/css/ : /javascript/, cache,
    async read(response) {
      verifyBytes(path, Buffer.from(await response.arrayBuffer()), digest);
    },
  });
}

async function checkSignedOut(get) {
  const checkAccess = (path, origin) => get(path, 401, {
    origin, type: /application\/json/, cache: /no-store/,
    async read(response, url) {
      const body = await response.json();
      assert.equal(body.code, 'unauthenticated', url);
      assert.deepEqual(Object.keys(body).sort(), ['code', 'message'], url);
    },
  });
  await Promise.all([
    get('/wholesale/', 302, { location: '/signin', cache: /no-store/ }),
    checkAccess('/api/wholesale/orders', trade),
    checkAccess('/api/admin/consumer/editor', admin),
    checkAccess(correctionReview, admin),
  ]);
}

async function verifyBuyerFixture(appRoot, revision) {
  verifyPins(revision);
  const { startEditorFixture } = await import(pathToFileURL(resolve(appRoot, 'test/editor-integration-fixture.mjs')).href);
  const fixture = await startEditorFixture();
  const get = makeGet((url, init) => fixture.runtime.dispatchFetch(url.href, init));
  async function post(origin, path, data, cookie) {
    const response = await fixture.request(origin, path, 'POST', data, cookie);
    const body = await response.json();
    assert.ok(response.ok, `${path}: ${JSON.stringify(body)}`);
    return { response, body };
  }
  try {
    const customer = await post(admin, '/api/admin/wholesale/customers', {
      business: 'Local Buyer', contact: 'Fixture Buyer', email: 'buyer@example.test', address: '10 Coffee Street',
      postcode: 'NR1 1AA', status: 'Active',
    }, fixture.cookie);
    const account = await post(admin, `/api/admin/wholesale/customers/${customer.body.customer.id}/account`, {
      username: 'releasebuyer',
    }, fixture.cookie);
    const { response } = await post(trade, '/api/wholesale/auth/change-password', {
      username: 'releasebuyer', password: account.body.temporaryPassword, newPassword: 'fixture-buyer-password',
    });
    const cookie = response.headers.getSetCookie().find(value => value.startsWith('sf_wholesale_session='))?.split(';')[0];
    assert.ok(cookie, 'The local Worker issued the fixture buyer session.');
    await get('/wholesale/', 200, {
      type: /text\/html/, cache: /no-store/, headers: { cookie },
      async read(response, url) {
        const html = await response.text();
        assert.ok(html.includes(`<meta name="sc-release" content="${revision}">`), 'Release marker on ' + url);
        verifyBuyerModule(html, immutable(entry, graph), url);
        verifySessionScript(html, immutable(core, coreFingerprint), url);
      },
    });
    const editorPage = get('/', 200, {
      origin: admin, type: /text\/html/, cache: /no-store/, headers: { cookie: fixture.cookie },
      async read(response, url) {
        const html = await response.text();
        assert.ok(html.includes(`<meta name="sc-release" content="${revision}">`), 'Release marker on ' + url);
        assert.ok(html.includes(`href="${immutable(editorCss, editorCssFingerprint)}"`), 'Admin editor stylesheet on ' + url);
        assert.ok(html.includes(`src="${immutable('/admin/consumer.js', graph)}"`), 'Admin Consumer module on ' + url);
        for (const path of ['/admin/wholesale.js', '/admin/wholesale-invoices.js', '/admin/quickbooks.js']) {
          assert.ok(html.includes(`src="${immutable(path, graph)}"`), `Admin module ${path} on ${url}`);
        }
      },
    });
    await Promise.all([editorPage, checkSignIn(get, revision), checkSignedOut(get), ...assets.map(asset => checkAsset(get, asset))]);
  } finally {
    await fixture.stop();
  }
  console.log('Verified the local Wholesale buyer and Admin editor pages and signed-out boundaries.');
}

export async function verifyLiveRelease(revision, request = fetch) {
  verifyPins(revision);
  const get = makeGet(request);
  for (let attempt = 0; ; attempt++) {
    try {
      await Promise.all([checkSignIn(get, revision), ...assets.map(asset => checkAsset(get, asset))]);
      break;
    } catch (error) {
      if (attempt >= 5) throw error;
      await pause(5000);
    }
  }
  await checkSignedOut(get);
  console.log('Verified the live Wholesale sign-in release marker, current and retained Admin and Wholesale assets, and signed-out correction boundary for ' + revision);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === '--package') {
    await verifyAssetPackage(process.argv[3], process.argv[4]);
  } else if (process.argv[2] === '--fixture') {
    await verifyBuyerFixture(process.argv[3], process.argv[4]);
  } else {
    await verifyLiveRelease(process.argv[2]);
  }
}
