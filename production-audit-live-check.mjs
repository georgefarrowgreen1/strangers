import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const retail = 'https://preview.staffstrangerscoffee.com';
const staff = 'https://staffstrangerscoffee.com';
const trade = 'https://strangerscoffee.trade';
const graph = 'e11ba83db5f017e98602';
const accountPage = '/account/';
const prefix = '/consumer-preview/assets/';
const entry = prefix + 'account-page.js';
const details = prefix + 'account.js';
const stylesheet = prefix + 'account.css';
const immutable = path => `/_releases/${graph}${path}`;
const reviewedAssets = [
  { path: entry, digest: '4765eea6a214454e93ffd93aef5fbe699b48e3c62661129c6c8777660c8ad77a' },
  { path: details, digest: '22d929368a43087d010879ca2df93b839d59f8708fbce43c9a1b627dae06078c' },
  { path: stylesheet, digest: '837c46b49ed12c327c8070e1bbd95915734cda9621f73ef05fc5dffa134747fb' },
];
const assets = reviewedAssets.flatMap(({ path, digest }) => [
  { path, digest, cache: /must-revalidate/ },
  { path: immutable(path), digest, cache: /immutable/ },
]);

function verifyPins(revision) {
  assert.match(revision ?? '', /^[a-f0-9]{40}$/, 'Pass the application SHA.');
  assert.match(graph, /^[a-f0-9]{20}$/, 'Use the reviewed Retail account asset graph.');
  for (const { path, digest } of reviewedAssets) assert.match(digest, /^[a-f0-9]{64}$/, `Reviewed digest for ${path}`);
}

function verifyBytes(path, bytes, digest) {
  assert.equal(createHash('sha256').update(bytes).digest('hex'), digest, `Asset digest for ${path}`);
  if (path === entry || path === immutable(entry)) {
    const dependency = bytes.toString().match(/^import\s*\{\s*setupAccount\s*\}\s*from\s*['"]([^'"]+)['"]/m)?.[1];
    assert.ok(dependency, `Saved account details import in ${path}`);
    assert.equal(new URL(dependency, retail + path).href, retail + (path === entry ? details : immutable(details)));
  }
}

function verifyAccountHtml(html, assetPath, page) {
  const scripts = [...html.matchAll(/<script\b[^>]*\btype="module"[^>]*\bsrc="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(scripts.filter(src => src.endsWith(entry)), [assetPath(entry)], `Account module on ${page}`);
  const styles = [...html.matchAll(/<link\b[^>]*\brel="stylesheet"[^>]*\bhref="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(styles.filter(href => href.endsWith(stylesheet)), [assetPath(stylesheet)], `Account stylesheet on ${page}`);
  assert.match(html, /<div class="account-profile-conflicts" hidden(?:="")?>\s*<p role="status"><\/p>/,
    `Empty account conflict notice on ${page}`);
}

async function verifyAssetPackage(assetRoot, revision) {
  verifyPins(revision);
  const manifest = JSON.parse(await readFile(join(assetRoot, '_releases/manifest.json'), 'utf8'));
  assert.equal(manifest.source, revision, 'Built asset manifest revision');
  assert.equal(manifest.current, graph, 'Built account module graph');
  for (const { path } of reviewedAssets) {
    assert.ok(manifest.files.includes(path), `Missing built asset ${path}`);
    assert.equal(manifest.byContent[path] ?? manifest.current, graph, `Built graph for ${path}`);
  }
  const html = await readFile(join(assetRoot, 'consumer-preview/account/index.html'), 'utf8');
  verifyAccountHtml(html, path => path, accountPage);
  await Promise.all(assets.map(async ({ path, digest }) => {
    verifyBytes(path, await readFile(join(assetRoot, path.slice(1))), digest);
  }));
  console.log('Verified the reviewed Retail account page and raw and immutable account assets in the built package for ' + revision);
}

function makeGet(request) {
  return async (origin, path, status, { type, cache, headers, read } = {}) => {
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
      assert.equal(response.headers.get('location'), null, url.href);
      assert.equal(response.headers.get('set-cookie'), null, url.href);
      await read?.(response, url.href);
    } finally {
      if (!response.bodyUsed) await response.body?.cancel();
    }
  };
}

function checkPage(get, revision, headers) {
  return get(retail, accountPage, 200, {
    type: /text\/html/, cache: /no-store/, headers,
    async read(response, url) {
      assert.equal(response.headers.get('referrer-policy'), 'no-referrer', url);
      const html = await response.text();
      assert.ok(html.includes(`<meta name="sc-release" content="${revision}">`), 'Release marker on ' + url);
      assert.equal(/<body[^>]*\bdata-retail-signed-in\b/.test(html), Boolean(headers), 'Account session marker on ' + url);
      verifyAccountHtml(html, immutable, url);
    },
  });
}

function checkAsset(get, { path, digest, cache }) {
  return get(retail, path, 200, {
    type: path.endsWith('.css') ? /text\/css/ : /javascript/, cache,
    async read(response) {
      verifyBytes(path, Buffer.from(await response.arrayBuffer()), digest);
    },
  });
}

function checkAccountBoundary(get) {
  return get(retail, '/api/account', 401, {
    type: /application\/json/, cache: /no-store/,
    async read(response, url) {
      const body = await response.json();
      assert.equal(body.error, 'sign_in_required', url);
      assert.deepEqual(Object.keys(body).sort(), ['error', 'message'], url);
    },
  });
}

async function verifyAccountFixture(appRoot, revision) {
  verifyPins(revision);
  const { startEditorFixture } = await import(pathToFileURL(resolve(appRoot, 'test/editor-integration-fixture.mjs')).href);
  const fixture = await startEditorFixture();
  const get = makeGet((url, init) => fixture.runtime.dispatchFetch(url.href, init));
  // Use a syntactically valid test cookie to hold the signed-in page variant. The
  // browser regression exercises the account reads and saves against a synthetic profile.
  const headers = { cookie: '__Host-strangers_consumer_session=' + Buffer.alloc(32, 19).toString('base64url') };
  try {
    await checkPage(get, revision, headers);
    await Promise.all(assets.map(asset => checkAsset(get, asset)));
  } finally {
    await fixture.stop();
  }
  console.log('Verified the local signed-in Retail account page serves the reviewed module graph.');
}

export async function verifyLiveRelease(revision, request = fetch) {
  verifyPins(revision);
  const get = makeGet(request);
  for (let attempt = 0; ; attempt++) {
    try {
      await Promise.all([checkPage(get, revision), ...assets.map(asset => checkAsset(get, asset))]);
      break;
    } catch (error) {
      if (attempt >= 5) throw error;
      await pause(5000);
    }
  }
  await Promise.all([
    checkAccountBoundary(get),
    ...[staff, trade].flatMap(origin =>
      ['/api/account', details, immutable(details)].map(path => get(origin, path, 404))),
  ]);
  console.log('Verified the live Retail account release marker, raw and immutable account assets, and signed-out boundaries for ' + revision);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === '--package') {
    await verifyAssetPackage(process.argv[3], process.argv[4]);
  } else if (process.argv[2] === '--fixture') {
    await verifyAccountFixture(process.argv[3], process.argv[4]);
  } else {
    await verifyLiveRelease(process.argv[2]);
  }
}
