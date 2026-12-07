import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';

const revision = process.argv[2];
assert.match(revision ?? '', /^[a-f0-9]{40}$/, 'Pass the merged application SHA.');

const staff = 'https://staffstrangerscoffee.com';
const admin = 'https://admin.staffstrangerscoffee.com';
const trade = 'https://strangerscoffee.trade';
const graph = 'f02a8b0186deec3e5901';
const assets = [
  {
    "path": "/admin/admin.css",
    "rawHash": "ac2a9a07ed2341caba3967e7813af6d937b371b01b5c02c5f50576e3c3332502",
    "versionedHash": "ac2a9a07ed2341caba3967e7813af6d937b371b01b5c02c5f50576e3c3332502"
  },
  {
    "path": "/admin/admin.js",
    "rawHash": "9fc754cbe3d1f250cbfc27099b1c0fe8525a29e64473fce74ffd3cf4b173ad06",
    "versionedHash": "9fc754cbe3d1f250cbfc27099b1c0fe8525a29e64473fce74ffd3cf4b173ad06"
  },
  {
    "path": "/admin/wholesale.js",
    "rawHash": "7ae0a8539f7193fb58a78020d3db19320fb1976387a305e8dbee72cc6b235e2f",
    "versionedHash": "7ae0a8539f7193fb58a78020d3db19320fb1976387a305e8dbee72cc6b235e2f"
  }
];
assert.match(graph, /^[a-f0-9]{20}$/);
assert.ok(assets.length > 0, 'Pin the changed Admin browser assets from the reviewed build.');

const get = (host, path) => fetch(new URL(path, host), {
  method: 'GET', redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(15000),
});

async function checkRelease() {
  const signIn = await get(staff, '/signin');
  assert.equal(signIn.status, 200);
  assert.match(signIn.headers.get('content-type') ?? '', /text\/html/);
  const html = await signIn.text();
  if (!html.includes('<meta name="sc-release" content="' + revision + '">')) return false;
  assert.ok(html.includes('"/_releases/' + graph + '/signin.js"'), 'Expected the reviewed asset graph on Staff sign-in');

  for (const { path, rawHash, versionedHash } of assets) {
    const versioned = '/_releases/' + graph + path;
    const contentType = path.endsWith('.css') ? /text\/css/ : /javascript/;
    for (const [assetPath, hash] of [[path, rawHash], [versioned, versionedHash]]) {
      const response = await get(admin, assetPath);
      if (assetPath === versioned && response.status === 404) {
        await response.body?.cancel();
        return false;
      }
      assert.equal(response.status, 200, assetPath);
      assert.match(response.headers.get('content-type') ?? '', contentType, assetPath);
      const actual = createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex');
      if (actual !== hash) return false;
    }
  }
  return true;
}

let verified = false;
for (let attempt = 0; attempt < 8; attempt++) {
  verified = await checkRelease();
  if (verified) break;
  if (attempt < 7) await pause(10000);
}
assert.ok(verified, 'The Staff sign-in release and Admin announcement assets did not propagate within the release check window.');

for (const [path, location] of [
  ['/', '/signin'],
  ['/admin', '/signin?next=%2Fadmin'],
  ['/signin', staff + '/signin?next=' + encodeURIComponent(admin + '/')],
]) {
  const response = await get(admin, path);
  assert.equal(response.status, 302, path);
  assert.equal(response.headers.get('location'), location, path);
  assert.match(response.headers.get('cache-control') ?? '', /no-store/, path);
  await response.body?.cancel();
}

const apiPath = '/api/admin/wholesale/announcement';
for (const [host, status, code] of [[admin, 401, 'unauthenticated'], [trade, 404, 'not_found']]) {
  const response = await get(host, apiPath);
  assert.equal(response.status, status, host + apiPath);
  assert.match(response.headers.get('cache-control') ?? '', /no-store/, host + apiPath);
  assert.equal((await response.json()).code, code, host + apiPath);
}

console.log('Verified the Admin wholesale announcement assets and signed-out access for ' + revision);
