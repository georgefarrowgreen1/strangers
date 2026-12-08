import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const staff = 'https://staffstrangerscoffee.com';
const trade = 'https://strangerscoffee.trade';
const retail = 'https://preview.staffstrangerscoffee.com';
const staffApps = ['https://admin.staffstrangerscoffee.com', 'https://rota.staffstrangerscoffee.com'];
const graph = 'ed1d81bc06383c68ecd6';
const cssId = '03e158561666d8e9319f';
const jsPath = '/wholesale/wholesale.js';
const cssPath = '/wholesale/wholesale.css';
const accountPath = '/wholesale/account-details.js';
const draftSession = '/api/wholesale/session?locationDrafts=1';
const jsRelease = `/_releases/${graph}${jsPath}`;
const cssRelease = `/_releases/${cssId}${cssPath}`;
const accountRelease = `/_releases/${graph}${accountPath}`;
const assets = [
  [jsPath, 'b9eb7c5033528ea0c6f3608b701b1d676de4479395e2885b55fa2d2e2271de41'],
  [jsRelease, 'b9eb7c5033528ea0c6f3608b701b1d676de4479395e2885b55fa2d2e2271de41'],
  [accountPath, 'bcad51ca001721c286577fd9030caab17e454733e114b273813fd4bf72c592a0'],
  [accountRelease, 'bcad51ca001721c286577fd9030caab17e454733e114b273813fd4bf72c592a0'],
  [cssPath, 'dde4ef1067be556d71c715a117ea3d6d467e3395529f19e93582eb07cae36ece'],
  [cssRelease, 'dde4ef1067be556d71c715a117ea3d6d467e3395529f19e93582eb07cae36ece'],
];

function verifyPins(revision) {
  assert.match(revision ?? '', /^[a-f0-9]{40}$/, 'Pass the application SHA.');
  for (const id of [graph, cssId]) assert.match(id, /^[a-f0-9]{20}$/, 'Use the reviewed asset path.');
  for (const [path, hash] of assets) assert.match(hash, /^[a-f0-9]{64}$/, path);
}

function verifyAssetBytes(path, bytes, expected) {
  assert.equal(createHash('sha256').update(bytes).digest('hex'), expected, `Asset digest for ${path}`);
  if (path === jsPath || path === jsRelease) {
    const specifier = bytes.toString('utf8').match(/\bfrom\s+(['"])([^'"]*\/account-details\.js)\1/)?.[2];
    assert.ok(specifier, `Account details import in ${path}`);
    const imported = new URL(specifier, trade + path);
    const expectedUrl = trade + (path === jsPath ? accountPath : accountRelease);
    assert.equal(imported.href, expectedUrl, `Resolved account details import in ${path}`);
  }
}

async function verifyAssetPackage(assetRoot, revision) {
  verifyPins(revision);
  const manifest = JSON.parse(await readFile(join(assetRoot, '_releases/manifest.json'), 'utf8'));
  assert.equal(manifest.source, revision, 'Source revision in the built asset manifest');
  assert.equal(manifest.current, graph, 'Built asset graph');
  for (const [path, id] of [[jsPath, graph], [accountPath, graph], [cssPath, cssId], ['/signin.js', graph], ['/wholesale/signin.js', graph]]) {
    assert.ok(manifest.files.includes(path), `Missing built asset ${path}`);
    assert.equal(manifest.byContent[path] ?? manifest.current, id, `Versioned path for ${path}`);
  }
  await Promise.all(assets.map(async ([path, expected]) => {
    verifyAssetBytes(path, await readFile(join(assetRoot, path.slice(1))), expected);
  }));
  console.log('Verified the reviewed wholesale JavaScript and CSS in the built asset package for ' + revision);
}

export async function verifyLiveRelease(revision, request = fetch) {
  verifyPins(revision);
  const get = (origin, path) => request(new URL(path, origin), {
    method: 'GET', redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(15000),
  });

  async function checkSignin(origin, script, stylesheet) {
    const path = '/signin';
    const url = origin + path;
    const response = await get(origin, path);
    try {
      assert.equal(response.status, 200, url);
      assert.match(response.headers.get('content-type') ?? '', /text\/html/, url);
      assert.match(response.headers.get('cache-control') ?? '', /no-store/, url);
      assert.equal(response.headers.get('set-cookie'), null, url);
      const html = await response.text();
      assert.ok(html.includes(`<meta name="sc-release" content="${revision}">`), 'Release marker on ' + url);
      const scripts = [...html.matchAll(/<script\b[^>]*\ssrc="([^"]+)"[^>]*>/g)].map(match => match[1]);
      assert.ok(scripts.includes(`/_releases/${graph}${script}`), 'Sign-in script graph on ' + url);
      if (stylesheet) {
        const styles = [...html.matchAll(/<link\b[^>]*\shref="([^"]+)"[^>]*>/g)].map(match => match[1]);
        assert.ok(styles.includes(stylesheet), 'Wholesale stylesheet version on ' + url);
      }
    } finally {
      if (!response.bodyUsed) await response.body?.cancel();
    }
  }

  async function checkAsset([path, expected]) {
    const url = trade + path;
    const response = await get(trade, path);
    try {
      assert.equal(response.status, 200, url);
      assert.match(response.headers.get('content-type') ?? '', path.endsWith('.css') ? /text\/css/ : /javascript/, url);
      assert.match(response.headers.get('cache-control') ?? '', path.startsWith('/_releases/') ? /immutable/ : /must-revalidate/, url);
      verifyAssetBytes(path, Buffer.from(await response.arrayBuffer()), expected);
    } finally {
      if (!response.bodyUsed) await response.body?.cancel();
    }
  }

  async function checkBoundary(origin, path, status, { location = null, code = null } = {}) {
    const url = origin + path;
    const response = await get(origin, path);
    try {
      assert.equal(response.status, status, url);
      if (location || code) assert.match(response.headers.get('cache-control') ?? '', /no-store/, url);
      assert.equal(response.headers.get('location'), location, url);
      assert.equal(response.headers.get('set-cookie'), null, url);
      if (code) {
        assert.match(response.headers.get('content-type') ?? '', /application\/json/, url);
        assert.equal((await response.json()).code, code, url);
      }
    } finally {
      if (!response.bodyUsed) await response.body?.cancel();
    }
  }

  for (let attempt = 0; ; attempt++) {
    try {
      await Promise.all([
        checkSignin(staff, '/signin.js'),
        checkSignin(trade, '/wholesale/signin.js', cssRelease),
        ...assets.map(checkAsset),
      ]);
      break;
    } catch (error) {
      if (attempt >= 5) throw error;
      await pause(5000);
    }
  }
  await Promise.all([
    checkBoundary(trade, '/', 302, { location: '/signin' }),
    checkBoundary(trade, '/wholesale/', 302, { location: '/signin' }),
    checkBoundary(trade, '/wholesale/staff-signin', 302, {
      location: `${staff}/signin?next=${encodeURIComponent(staff + '/wholesale/')}`,
    }),
    ...['/api/wholesale/account', '/api/wholesale/session', draftSession]
      .map(path => checkBoundary(trade, path, 401, { code: 'unauthenticated' })),
    ...['/api/auth/me', '/api/admin/wholesale/customers']
      .map(path => checkBoundary(trade, path, 404, { code: 'not_found' })),
    ...staffApps.map(origin => checkBoundary(origin, accountRelease, 404)),
    ...['/wholesale/', '/api/wholesale/account', draftSession, jsPath, cssPath, accountPath, jsRelease, cssRelease, accountRelease]
      .map(path => checkBoundary(retail, path, 404)),
  ]);
  console.log('Verified the Staff and Trade sign-in revisions, wholesale JavaScript and CSS, and signed-out access boundaries for ' + revision);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === '--package') {
    await verifyAssetPackage(process.argv[3], process.argv[4]);
  } else {
    await verifyLiveRelease(process.argv[2]);
  }
}
