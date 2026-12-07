import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';

const revision = process.argv[2];
assert.match(revision || '', /^[a-f0-9]{40}$/);
const staff = 'https://staffstrangerscoffee.com';
const admin = 'https://admin.staffstrangerscoffee.com';
const get = url => fetch(url, { redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(15000) });
const expectedGraph = '/_releases/130f29011d88fd232503';
const assets = [
  {
    path: '/admin/wholesale-insights.js',
    versionedPath: expectedGraph + '/admin/wholesale-insights.js',
    contentType: /javascript/,
    priorHash: 'd2e86b71d36187db9194e267789b8896df3063eb8119f1e5ead6d3b433463cd9',
    rawHash: '6c3e8ac128cec666daed4e89f838250a7355d4703f4194518449a3ea5f6d9b03',
    versionedHash: 'c13415723999d46bc1f3d6606d44819194760492b97b223e88f58ba8a1fe58f5',
  },
  {
    path: '/admin/wholesale-insights.css',
    versionedPath: '/_releases/bd4910698aa8f46f8500/admin/wholesale-insights.css',
    contentType: /text\/css/,
    priorHash: 'f37b7d834df0839685c78d515037cc4be1a708790cef7d847fca14c0dd6a9e3b',
    rawHash: '44ac1ca48a6a214a4c65f69e2c38496f06a3d553ff21339f529c8a98ff6f51f7',
    versionedHash: '44ac1ca48a6a214a4c65f69e2c38496f06a3d553ff21339f529c8a98ff6f51f7',
  },
];

async function checkInsightsAssets() {
  const signIn = await get(staff + '/signin');
  assert.equal(signIn.status, 200);
  assert.match(signIn.headers.get('content-type') || '', /text\/html/);
  const html = await signIn.text();
  if (!html.includes('<meta name="sc-release" content="' + revision + '">')) return false;
  assert.ok(html.includes('"' + expectedGraph + '/signin.js"'), 'Expected the reviewed asset graph on Staff sign-in');

  for (const { path, versionedPath, contentType, priorHash, rawHash, versionedHash } of assets) {
    for (const [assetPath, hash] of [[path, rawHash], [versionedPath, versionedHash]]) {
      const url = admin + assetPath;
      const response = await get(url);
      if (assetPath === versionedPath && response.status === 404) {
        await response.body?.cancel();
        return false;
      }
      assert.equal(response.status, 200, url);
      assert.match(response.headers.get('content-type') || '', contentType, url);
      const actual = createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex');
      if (assetPath === path && actual !== hash && actual === priorHash) return false;
      assert.equal(actual, hash, url);
    }
  }
  return true;
}

let verified = false;
for (let attempt = 0; attempt < 8; attempt++) {
  verified = await checkInsightsAssets();
  if (verified) break;
  if (attempt < 7) await pause(10000);
}
assert.ok(verified, 'Staff sign-in and the Admin Insights assets did not propagate within the release check window');

const page = await get(admin + '/admin');
assert.equal(page.status, 302);
assert.equal(new URL(page.headers.get('location'), admin).href, admin + '/signin?next=%2Fadmin');
await page.body?.cancel();

for (const apiPath of ['', '/history', '/history/rows']) {
  const response = await get(admin + '/api/admin/wholesale/insights' + apiPath);
  assert.equal(response.status, 401, apiPath);
  await response.body?.cancel();
}

console.log('Verified the reviewed Admin Insights asset and sign-in boundary for ' + revision);
