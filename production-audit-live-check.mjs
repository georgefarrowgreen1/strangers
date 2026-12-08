import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const staff = 'https://staffstrangerscoffee.com';
const trade = 'https://strangerscoffee.trade';
const retail = 'https://preview.staffstrangerscoffee.com';
const graph = 'a73f999b6384ce90ab67';
const stylesheet = '/wholesale/catalogue.css';
const stylesheetId = '7dd6dc532f941c3e6276';
const stylesheetDigest = '861642611dec409f860e8384bc9404e825d37f553e96d2b32e3f46cda641c836';
const immutableStylesheet = `/_releases/${stylesheetId}${stylesheet}`;

function verifyPins(revision) {
  assert.match(revision ?? '', /^[a-f0-9]{40}$/, 'Pass the application SHA.');
  assert.match(graph, /^[a-f0-9]{20}$/, 'Use the reviewed asset graph.');
  assert.match(stylesheetId, /^[a-f0-9]{20}$/, 'Use the reviewed catalogue stylesheet path.');
  assert.match(stylesheetDigest, /^[a-f0-9]{64}$/, 'Use the reviewed catalogue stylesheet digest.');
}

function verifyBytes(path, bytes) {
  assert.equal(createHash('sha256').update(bytes).digest('hex'), stylesheetDigest, `Stylesheet digest for ${path}`);
}

function verifyReleaseMarker(html, revision, page) {
  assert.ok(html.includes(`<meta name="sc-release" content="${revision}">`), `Release marker on ${page}`);
}

const stylesheetPaths = html =>
  [...html.matchAll(/<link\b[^>]*\srel="stylesheet"[^>]*\shref="([^"]+)"/g)].map(match => match[1]);

async function verifyAssetPackage(assetRoot, revision) {
  verifyPins(revision);
  const manifest = JSON.parse(await readFile(join(assetRoot, '_releases/manifest.json'), 'utf8'));
  assert.equal(manifest.source, revision, 'Source revision in the built asset manifest');
  assert.equal(manifest.current, graph, 'Built asset graph');
  assert.ok(manifest.files.includes(stylesheet), 'Missing packaged catalogue stylesheet');
  assert.equal(manifest.byContent[stylesheet], stylesheetId, 'Immutable catalogue stylesheet ID');
  const html = await readFile(join(assetRoot, 'wholesale/index.html'), 'utf8');
  assert.deepEqual(stylesheetPaths(html).filter(path => path.endsWith(stylesheet)), [stylesheet]);
  for (const path of [stylesheet, immutableStylesheet]) verifyBytes(path, await readFile(join(assetRoot, path.slice(1))));
  console.log('Verified raw and immutable Wholesale catalogue stylesheet bytes in the built package for ' + revision);
}

function makeGet(request) {
  return (origin, path, headers) => request(new URL(path, origin), {
    method: 'GET', redirect: 'manual', cache: 'no-store', headers, signal: AbortSignal.timeout(15000),
  });
}

async function checkPage(get, origin, path, headers) {
  const page = origin + path;
  const response = await get(origin, path, headers);
  try {
    assert.equal(response.status, 200, page);
    assert.match(response.headers.get('content-type') ?? '', /text\/html/, page);
    assert.match(response.headers.get('cache-control') ?? '', /no-store/, page);
    if (!headers) assert.equal(response.headers.get('set-cookie'), null, page);
    return await response.text();
  } finally {
    if (!response.bodyUsed) await response.body?.cancel();
  }
}

async function checkStylesheet(get, origin, path, cacheControl) {
  const url = origin + path;
  const response = await get(origin, path);
  try {
    assert.equal(response.status, 200, url);
    assert.match(response.headers.get('content-type') ?? '', /text\/css/, url);
    assert.match(response.headers.get('cache-control') ?? '', cacheControl, url);
    assert.equal(response.headers.get('set-cookie'), null, url);
    verifyBytes(url, Buffer.from(await response.arrayBuffer()));
  } finally {
    if (!response.bodyUsed) await response.body?.cancel();
  }
}

async function checkBoundary(get, origin, path, status, { location = null, code = null } = {}) {
  const url = origin + path;
  const response = await get(origin, path);
  try {
    assert.equal(response.status, status, url);
    if (location || code) assert.match(response.headers.get('cache-control') ?? '', /no-store/, url);
    assert.equal(response.headers.get('location'), location, url);
    assert.equal(response.headers.get('set-cookie'), null, url);
    if (code) {
      assert.match(response.headers.get('content-type') ?? '', /application\/json/, url);
      const error = await response.json();
      assert.equal(error.code, code, url);
      assert.deepEqual(Object.keys(error).sort(), ['code', 'message'], url);
    }
  } finally {
    if (!response.bodyUsed) await response.body?.cancel();
  }
}

async function verifyWholesaleFixture(appRoot, revision) {
  verifyPins(revision);
  const { SETUP_CODE, startServer } = await import(pathToFileURL(resolve(appRoot, 'test/harness.mjs')).href);
  const server = await startServer();
  const get = makeGet(fetch);
  const post = async (path, data, cookie) => {
    const response = await fetch(new URL(path, server.base), {
      method: 'POST', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(data), signal: AbortSignal.timeout(15000),
    });
    const body = await response.json();
    assert.ok(response.ok, `Local fixture ${path} returned ${response.status}`);
    const session = response.headers.getSetCookie().find(value => /^sf(?:bb|_wholesale)_session=[\w-]/.test(value));
    return { body, cookie: session?.split(';')[0] };
  };
  try {
    const admin = await post('/api/auth/setup', {
      name: 'Catalogue Admin', username: 'picker-admin', password: 'fixture-admin-password', code: SETUP_CODE,
    });
    assert.ok(admin.cookie, 'Local fixture issued an Admin session');
    const { body: { customer } } = await post('/api/admin/wholesale/customers', {
      business: 'Fixture Coffee', contact: 'Fixture Buyer', email: 'buyer@example.test', status: 'Active',
    }, admin.cookie);
    const username = 'pickerbuyer';
    const { body: account } = await post(`/api/admin/wholesale/customers/${customer.id}/account`, { username }, admin.cookie);
    const buyer = await post('/api/wholesale/auth/change-password', {
      username, password: account.temporaryPassword, newPassword: 'fixture-buyer-password',
    });
    assert.match(buyer.cookie ?? '', /^sf_wholesale_session=/, 'Local fixture issued a Wholesale buyer session');
    await checkBoundary(get, server.base, '/wholesale/', 302, { location: '/wholesale/signin' });
    await checkBoundary(get, server.base, '/api/wholesale/catalogue', 401, { code: 'unauthenticated' });
    const html = await checkPage(get, server.base, '/wholesale/', { cookie: buyer.cookie });
    verifyReleaseMarker(html, revision, 'the local signed-in Wholesale catalogue');
    assert.deepEqual(stylesheetPaths(html).filter(path => path.endsWith(stylesheet)), [immutableStylesheet]);
    await checkStylesheet(get, server.base, immutableStylesheet, /immutable/);
  } finally {
    await server.stop();
  }
  console.log('Verified a signed-in Wholesale fixture buyer receives the reviewed immutable catalogue stylesheet.');
}

export async function verifyLiveRelease(revision, request = fetch) {
  verifyPins(revision);
  const get = makeGet(request);

  for (let attempt = 0; ; attempt++) {
    try {
      await Promise.all([
        ...[staff, trade].map(origin => checkPage(get, origin, '/signin')
          .then(html => verifyReleaseMarker(html, revision, origin + '/signin'))),
        checkStylesheet(get, trade, stylesheet, /must-revalidate/),
        checkStylesheet(get, trade, immutableStylesheet, /immutable/),
      ]);
      break;
    } catch (error) {
      if (attempt >= 5) throw error;
      await pause(5000);
    }
  }
  await Promise.all([
    ...['/', '/wholesale/', '/wholesale/catalogue.js'].map(path => checkBoundary(get, trade, path, 302, { location: '/signin' })),
    ...['/api/wholesale/catalogue', '/api/wholesale/session']
      .map(path => checkBoundary(get, trade, path, 401, { code: 'unauthenticated' })),
    checkBoundary(get, trade, '/api/admin/wholesale/customers', 404, { code: 'not_found' }),
    ...['/wholesale/', '/api/wholesale/catalogue', stylesheet, immutableStylesheet].map(path => checkBoundary(get, retail, path, 404)),
  ]);
  console.log('Verified the Staff and Trade sign-in revisions, raw and immutable catalogue stylesheet, and signed-out boundaries for ' + revision);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === '--package') {
    await verifyAssetPackage(process.argv[3], process.argv[4]);
  } else if (process.argv[2] === '--fixture') {
    await verifyWholesaleFixture(process.argv[3], process.argv[4]);
  } else {
    await verifyLiveRelease(process.argv[2]);
  }
}
