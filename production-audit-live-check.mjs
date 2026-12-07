import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';

const revision = process.argv[2];
assert.match(revision ?? '', /^[a-f0-9]{40}$/, 'Pass the merged application SHA.');
const admin = 'https://admin.staffstrangerscoffee.com';
const staff = 'https://staffstrangerscoffee.com';
const preview = 'https://preview.staffstrangerscoffee.com';
const courier = '/api/admin/wholesale/bike-courier';
const marker = '<meta name="sc-release" content="' + revision + '">';
const expectedAssets = [
  ['/admin/bike-courier.js', '12c86bb8aba4e2c23cd9ffa708d4894781262a484e53d5031edc8dcd84c3d2d7'],
  ['/_releases/4b2e0067a1b3af7fb4d1/admin/bike-courier.js', '12c86bb8aba4e2c23cd9ffa708d4894781262a484e53d5031edc8dcd84c3d2d7'],
  ['/admin/bike-courier.css', 'b75493bbb4cfe0bda95bc3b9d65ce27e7a30e797d1bc3c1197c93b796057b9f2'],
  ['/_releases/56603889db1f95443c51/admin/bike-courier.css', 'b75493bbb4cfe0bda95bc3b9d65ce27e7a30e797d1bc3c1197c93b796057b9f2'],
];

const get = (origin, path) => fetch(new URL(path, origin), {
  method: 'GET', redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(15000),
});

async function checkSignin() {
  const response = await get(staff, '/signin');
  try {
    if (response.status === 503) return false;
    assert.equal(response.status, 200, staff + '/signin');
    assert.match(response.headers.get('content-type') ?? '', /text\/html/, staff + '/signin');
    return (await response.text()).includes(marker);
  } finally {
    if (!response.bodyUsed) await response.body?.cancel();
  }
}

async function checkAsset([path, expected]) {
  const response = await get(admin, path);
  try {
    if (response.status === 404 || response.status === 503) return false;
    assert.equal(response.status, 200, path);
    const type = path.endsWith('.css') ? /text\/css/ : /javascript/;
    assert.match(response.headers.get('content-type') ?? '', type, path);
    const cache = path.startsWith('/_releases/') ? /immutable/ : /must-revalidate/;
    assert.match(response.headers.get('cache-control') ?? '', cache, path);
    return createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex') === expected;
  } finally {
    if (!response.bodyUsed) await response.body?.cancel();
  }
}

async function checkBoundary(origin, path, status, headers = {}) {
  const response = await get(origin, path);
  const url = origin + path;
  try {
    assert.equal(response.status, status, url);
    for (const [header, expected] of Object.entries(headers)) {
      assert.equal(response.headers.get(header), expected, url);
    }
    assert.equal(response.headers.get('set-cookie'), null, url);
  } finally {
    await response.body?.cancel();
  }
}

let verified = false;
for (let attempt = 0; attempt < 6; attempt++) {
  if (await checkSignin() && (await Promise.all(expectedAssets.map(checkAsset))).every(Boolean)) {
    verified = true;
    break;
  }
  if (attempt < 5) await pause(5000);
}
assert.ok(verified, 'The Staff sign-in revision and reviewed raw and immutable Bike courier assets did not propagate within the release check window.');
const signedOut = {'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store'};
await Promise.all([
  checkBoundary(admin, '/', 302, {location: '/signin'}),
  checkBoundary(admin, '/signin', 302, {location: staff + '/signin?next=' + encodeURIComponent(admin + '/')}),
  checkBoundary(admin, courier, 401, signedOut),
  checkBoundary(admin, courier + '/notifications', 401, signedOut),
  checkBoundary(preview, courier, 404),
  checkBoundary(preview, courier + '/notifications', 404),
]);
console.log('Verified the Staff sign-in revision, Bike courier assets, and signed-out Admin and courier API boundaries for ' + revision);
