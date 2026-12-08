import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const trade = 'https://strangerscoffee.trade';
const admin = 'https://admin.staffstrangerscoffee.com';
const retail = 'https://preview.staffstrangerscoffee.com';
const graph = 'e351233b6662b6b80fc0';
const previousGraph = '379e35c9ab74d6a982cb';
const entry = '/wholesale/wholesale.js';
const immutable = (path, fingerprint) => `/_releases/${fingerprint}${path}`;
const assets = [
  { path: entry, digest: '71ee235782524bcfc6350d8ee66d257bb8fb594069450dd2ebf505d6072799e6', cache: /must-revalidate/ },
  { path: immutable(entry, graph), digest: '71ee235782524bcfc6350d8ee66d257bb8fb594069450dd2ebf505d6072799e6', cache: /immutable/ },
  { path: immutable(entry, previousGraph), digest: '212671915ca67feb81164ca08e552ee98b47d93ea3a9018b33b6424dd12f3a62', cache: /immutable/ },
];

function verifyPins(revision) {
  assert.match(revision ?? '', /^[a-f0-9]{40}$/, 'Pass the application SHA.');
  assert.match(graph, /^[a-f0-9]{20}$/, 'Current browser asset graph');
  assert.match(previousGraph, /^[a-f0-9]{20}$/, 'Previous browser asset graph');
  assert.notEqual(graph, previousGraph);
  for (const { path, digest } of assets) assert.match(digest, /^[a-f0-9]{64}$/, `Reviewed digest for ${path}`);
}

function verifyBytes(path, bytes, digest) {
  assert.equal(createHash('sha256').update(bytes).digest('hex'), digest, `Asset digest for ${path}`);
}

function verifyBuyerModule(html, expected, page) {
  const scripts = [...html.matchAll(/<script\b[^>]*\btype="module"[^>]*\bsrc="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(scripts.filter(src => src.endsWith(entry)), [expected], `Wholesale buyer module on ${page}`);
}

async function verifyAssetPackage(assetRoot, revision) {
  verifyPins(revision);
  const manifest = JSON.parse(await readFile(join(assetRoot, '_releases/manifest.json'), 'utf8'));
  assert.equal(manifest.source, revision, 'Built asset manifest revision');
  assert.equal(manifest.current, graph, 'Built browser asset graph');
  assert.equal(manifest.previous, previousGraph, 'Previous browser asset graph');
  assert.ok(manifest.retained.includes(previousGraph), 'Previous browser asset graph is retained');
  assert.ok(manifest.files.includes(entry), 'Built Wholesale buyer entry');
  assert.equal(manifest.byContent[entry] ?? manifest.current, graph);
  verifyBuyerModule(await readFile(join(assetRoot, 'wholesale/index.html'), 'utf8'), entry, '/wholesale/');
  await Promise.all(assets.map(async ({ path, digest }) => {
    verifyBytes(path, await readFile(join(assetRoot, path.slice(1))), digest);
  }));
  console.log('Verified the built Wholesale buyer entry and retained entry for ' + revision);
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

function checkSignedOut(get) {
  const privateJson = (path, headers) => get(path, 401, {
    headers, type: /application\/json/, cache: /no-store/,
    async read(response, url) {
      const body = await response.json();
      assert.equal(body.code, 'unauthenticated', url);
      assert.deepEqual(Object.keys(body).sort(), ['code', 'message'], url);
    },
  });
  return Promise.all([
    get('/wholesale/', 302, { location: '/signin', cache: /no-store/ }),
    get('/wholesale/catalogue.js', 302, { location: '/signin', cache: /no-store/ }),
    privateJson('/api/wholesale/catalogue'),
    privateJson('/api/wholesale/session'),
    privateJson('/api/wholesale/orders'),
    get('/api/wholesale/catalogue', 404, { origin: retail }),
    get(entry, 404, { origin: retail }),
    ...assets.slice(1).map(({ path }) => get(path, 404, { origin: retail })),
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
    const headers = { cookie };
    await Promise.all([
      get('/wholesale/', 200, {
        type: /text\/html/, cache: /no-store/, headers,
        async read(response, url) {
          const html = await response.text();
          assert.ok(html.includes(`<meta name="sc-release" content="${revision}">`), 'Release marker on ' + url);
          verifyBuyerModule(html, immutable(entry, graph), url);
        },
      }),
      get('/api/wholesale/catalogue', 200, {
        type: /application\/json/, cache: /no-store/, headers,
        async read(response, url) {
          const body = await response.json();
          assert.ok(Array.isArray(body.products) && body.products.length > 0, url);
        },
      }),
      get('/api/wholesale/session', 200, {
        type: /application\/json/, cache: /no-store/, headers,
        async read(response, url) {
          const body = await response.json();
          assert.equal(body.customer?.id, customer.body.customer.id, url);
        },
      }),
      checkSignIn(get, revision),
      checkSignedOut(get),
      ...assets.map(asset => checkAsset(get, asset)),
    ]);
  } finally {
    await fixture.stop();
  }
  console.log('Verified the authenticated local buyer page, read-only buyer routes, and signed-out boundaries.');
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
  console.log('Verified the live Wholesale sign-in release marker, current and retained buyer asset digests, and signed-out boundaries for ' + revision);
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
