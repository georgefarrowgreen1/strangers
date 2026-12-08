import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';

const revision = process.argv[2];
assert.match(revision ?? '', /^[a-f0-9]{40}$/, 'Pass the merged application SHA.');
const staff = 'https://staffstrangerscoffee.com';
const rota = 'https://rota.staffstrangerscoffee.com';
const assetId = 'b5e2170562885dc84234';
const raw = 'efca4de86e4bccef06704dbfa355f33473d806e80446db801d9442453a86c9b0';
const immutable = 'efca4de86e4bccef06704dbfa355f33473d806e80446db801d9442453a86c9b0';
assert.match(assetId, /^[a-f0-9]{20}$/, 'Use the reviewed planner release path.');
for (const hash of [raw, immutable]) assert.match(hash, /^[a-f0-9]{64}$/, 'Use the reviewed planner digest.');
const marker = '<meta name="sc-release" content="' + revision + '">';
const assets = [
  ['/rota/planner.js', raw],
  ['/_releases/' + assetId + '/rota/planner.js', immutable],
];

const get = (origin, path) => fetch(new URL(path, origin), {
  method: 'GET', redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(15000),
});

async function checkSignin() {
  const path = '/signin';
  const response = await get(staff, path);
  try {
    if (response.status === 503) return false;
    assert.equal(response.status, 200, staff + path);
    assert.match(response.headers.get('content-type') ?? '', /text\/html/, staff + path);
    assert.match(response.headers.get('cache-control') ?? '', /no-store/, staff + path);
    assert.equal(response.headers.get('set-cookie'), null, staff + path);
    return (await response.text()).includes(marker);
  } finally {
    if (!response.bodyUsed) await response.body?.cancel();
  }
}

async function checkAsset([path, expected]) {
  const response = await get(rota, path);
  try {
    if (response.status === 404 || response.status === 503) return false;
    assert.equal(response.status, 200, path);
    assert.match(response.headers.get('content-type') ?? '', /javascript/, path);
    assert.match(response.headers.get('cache-control') ?? '', path.startsWith('/_releases/') ? /immutable/ : /must-revalidate/, path);
    return createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex') === expected;
  } finally {
    if (!response.bodyUsed) await response.body?.cancel();
  }
}

async function checkBoundary(path, status, location = null) {
  const response = await get(rota, path);
  try {
    assert.equal(response.status, status, path);
    assert.match(response.headers.get('cache-control') ?? '', /no-store/, path);
    assert.equal(response.headers.get('location'), location, path);
    assert.equal(response.headers.get('set-cookie'), null, path);
    if (status === 401) {
      assert.match(response.headers.get('content-type') ?? '', /application\/json/, path);
      assert.equal((await response.json()).code, 'unauthenticated', path);
    }
  } finally {
    if (!response.bodyUsed) await response.body?.cancel();
  }
}

let verified = false;
for (let attempt = 0; attempt < 6; attempt++) {
  if (await checkSignin() && (await Promise.all(assets.map(checkAsset))).every(Boolean)) {
    verified = true;
    break;
  }
  if (attempt < 5) await pause(5000);
}
assert.ok(verified, 'The Staff sign-in revision and reviewed raw and immutable Rota planner did not propagate within the release check window.');
await Promise.all([
  checkBoundary('/', 302, '/signin'),
  checkBoundary('/rota/', 302, '/'),
  checkBoundary('/signin', 302, staff + '/signin?next=' + encodeURIComponent(rota + '/')),
  ...['week', 'shifts', 'suggest'].map(route => checkBoundary('/api/rota/' + route, 401)),
]);
console.log('Verified the Staff sign-in revision, raw and immutable Rota planner and signed-out Rota routes for ' + revision);
