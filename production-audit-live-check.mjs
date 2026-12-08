import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';

const revision = process.argv[2];
assert.match(revision ?? '', /^[a-f0-9]{40}$/, 'Pass the merged application SHA.');
const staff = 'https://staffstrangerscoffee.com';
const admin = 'https://admin.staffstrangerscoffee.com';
const graph = 'b5e2170562885dc84234';
const cssId = 'bd4910698aa8f46f8500';
for (const id of [graph, cssId]) assert.match(id, /^[a-f0-9]{20}$/, 'Use the reviewed asset path.');
const assets = [
  ['/admin/wholesale-insights.js', '6c3e8ac128cec666daed4e89f838250a7355d4703f4194518449a3ea5f6d9b03'],
  [`/_releases/${graph}/admin/wholesale-insights.js`, 'f40f022cd3baecf0b005d5f6d32837aa7afdc6989d3b4a088a9c3399d508845f'],
  ['/admin/wholesale-insights.css', '44ac1ca48a6a214a4c65f69e2c38496f06a3d553ff21339f529c8a98ff6f51f7'],
  [`/_releases/${cssId}/admin/wholesale-insights.css`, '44ac1ca48a6a214a4c65f69e2c38496f06a3d553ff21339f529c8a98ff6f51f7'],
];
for (const [path, hash] of assets) assert.match(hash, /^[a-f0-9]{64}$/, path);
const marker = `<meta name="sc-release" content="${revision}">`;
const insights = '/api/admin/wholesale/insights';

const get = (origin, path) => fetch(new URL(path, origin), {
  method: 'GET', redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(15000),
});

async function checkSignin() {
  const path = '/signin';
  const response = await get(staff, path);
  try {
    if (response.status === 503) return false;
    assert.equal(response.status, 200, staff + path);
    assert.match(response.headers.get('content-type') ?? '', /text\/html/, path);
    assert.match(response.headers.get('cache-control') ?? '', /no-store/, path);
    assert.equal(response.headers.get('set-cookie'), null, path);
    const html = await response.text();
    if (!html.includes(marker)) return false;
    assert.ok(html.includes(`"/_releases/${graph}/signin.js"`), 'Staff sign-in should load the reviewed asset graph.');
    return true;
  } finally {
    if (!response.bodyUsed) await response.body?.cancel();
  }
}

async function checkAsset([path, expected]) {
  const response = await get(admin, path);
  try {
    if (response.status === 404 || response.status === 503) return false;
    assert.equal(response.status, 200, path);
    assert.match(response.headers.get('content-type') ?? '', path.endsWith('.css') ? /text\/css/ : /javascript/, path);
    assert.match(response.headers.get('cache-control') ?? '', path.startsWith('/_releases/') ? /immutable/ : /must-revalidate/, path);
    return createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex') === expected;
  } finally {
    if (!response.bodyUsed) await response.body?.cancel();
  }
}

async function checkBoundary(path, status, location = null) {
  const response = await get(admin, path);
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
assert.ok(verified, 'The Staff sign-in revision and reviewed Admin Insights assets did not propagate within the release check window.');
await Promise.all([
  checkBoundary('/admin', 302, '/signin?next=%2Fadmin'),
  ...['', '?customer=release-check', '/history', '/history/rows', '/settings']
    .map(suffix => checkBoundary(insights + suffix, 401)),
]);
console.log('Verified the Staff sign-in revision, raw and immutable Admin Insights assets, and signed-out Insights routes for ' + revision);
