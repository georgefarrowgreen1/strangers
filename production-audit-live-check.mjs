import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';

const revision = process.argv[2];
assert.match(revision ?? '', /^[a-f0-9]{40}$/, 'Pass the merged application SHA.');
const origin = 'https://staffstrangerscoffee.com';
const marker = '<meta name="sc-release" content="' + revision + '">';
const expectedAssets = [
  ['/diary/today.js', 'c7c47028154f701888251edad58a91956a60602f0a3e68f48684a2a89a60df90'],
  ['/_releases/c3164c07a9ce07836625/diary/today.js', 'c7c47028154f701888251edad58a91956a60602f0a3e68f48684a2a89a60df90'],
];

const get = path => fetch(new URL(path, origin), {
  method: 'GET', redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(15000),
});

async function checkSignin() {
  const response = await get('/signin');
  try {
    if (response.status === 503) return false;
    assert.equal(response.status, 200, '/signin');
    assert.match(response.headers.get('content-type') ?? '', /text\/html/, '/signin');
    return (await response.text()).includes(marker);
  } finally {
    if (!response.bodyUsed) await response.body?.cancel();
  }
}

async function checkAsset([path, expected]) {
  const response = await get(path);
  try {
    if (response.status === 404 || response.status === 503) return false;
    assert.equal(response.status, 200, path);
    assert.match(response.headers.get('content-type') ?? '', /javascript/, path);
    if (path.startsWith('/_releases/')) assert.match(response.headers.get('cache-control') ?? '', /immutable/, path);
    return createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex') === expected;
  } finally {
    if (!response.bodyUsed) await response.body?.cancel();
  }
}

async function checkBoundary(path, status, header, expected) {
  const response = await get(path);
  try {
    assert.equal(response.status, status, path);
    assert.equal(response.headers.get(header), expected, path);
    assert.equal(response.headers.get('set-cookie'), null, path);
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
assert.ok(verified, 'The Staff sign-in revision and reviewed raw and immutable Today script did not propagate within the release check window.');
await Promise.all([
  checkBoundary('/', 302, 'location', '/signin'),
  checkBoundary('/api/db/query', 401, 'content-type', 'application/json; charset=utf-8'),
]);
console.log('Verified the Staff sign-in revision, Today script, and signed-out Diary and data routes for ' + revision);
