import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';

const revision = process.argv[2];
assert.match(revision ?? '', /^[a-f0-9]{40}$/, 'Pass the merged application SHA.');
const origin = 'https://preview.staffstrangerscoffee.com';
const graph = '706b0c58465d599bac92';
const accountAssets = '/consumer-preview/assets/';
const accountEntry = '/consumer-preview/assets/account-page.js';
const expectedAssets = [
  ['account.js', 'c1830e1c72c97f7768cee708877117e91c1ae9307d5c8bf3a4c1d0927d1986ae', 'c1830e1c72c97f7768cee708877117e91c1ae9307d5c8bf3a4c1d0927d1986ae'],
  ['account.css', '92c7968c1a0e8e3a831176e8f461f547cfcc4c9c2c30229d18bf42d58ec768ca', '92c7968c1a0e8e3a831176e8f461f547cfcc4c9c2c30229d18bf42d58ec768ca'],
];
const expectedDigests = expectedAssets.flatMap(([file, raw, immutable]) => [
  [accountAssets + file, raw],
  ['/_releases/' + graph + accountAssets + file, immutable],
]);
const marker = '<meta name="sc-release" content="' + revision + '">';
const pagePaths = ['/account/', '/account/?mode=forgot&return_to=%2Fcheckout%2F', '/account/?mode=reset', '/account/?mode=register'];

const get = path => fetch(new URL(path, origin), {
  method: 'GET', redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(15000),
});

async function checkPage(path) {
  const response = await get(path);
  if (response.status === 503) {
    await response.body?.cancel();
    return false;
  }
  assert.equal(response.status, 200, path);
  assert.match(response.headers.get('content-type') ?? '', /text\/html/, path);
  assert.match(response.headers.get('x-robots-tag') ?? '', /noindex/, path);
  const html = await response.text();
  if (!html.includes(marker)) return false;
  assert.ok(html.includes('/_releases/' + graph + accountEntry), path + ' should load the reviewed account module graph.');
  assert.ok(html.includes('/_releases/' + graph + accountAssets + 'account.css'), path + ' should load the reviewed account stylesheet.');
  return true;
}

async function checkAsset([path, expected]) {
  const response = await get(path);
  if (response.status === 404 || response.status === 503) {
    await response.body?.cancel();
    return false;
  }
  assert.equal(response.status, 200, path);
  const mime = path.endsWith('.css') ? /text\/css/ : /javascript/;
  assert.match(response.headers.get('content-type') ?? '', mime, path);
  if (path.startsWith('/_releases/')) assert.match(response.headers.get('cache-control') ?? '', /immutable/, path);
  return createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex') === expected;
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
  if ((await Promise.all(pagePaths.map(checkPage))).every(Boolean)
      && (await Promise.all(expectedDigests.map(checkAsset))).every(Boolean)) {
    verified = true;
    break;
  }
  if (attempt < 5) await pause(5000);
}
assert.ok(verified, 'The account pages and reviewed raw and immutable assets did not propagate within the release check window.');
await Promise.all([
  checkBoundary('/signin', 302, 'location', '/account/'),
  checkBoundary('/api/account', 401, 'content-type', 'application/json; charset=utf-8'),
  checkBoundary('/consumer-auth/register', 405, 'allow', 'POST'),
  checkBoundary('/consumer-auth/forgot', 405, 'allow', 'POST'),
  checkBoundary('/consumer-auth/reset', 405, 'allow', 'POST'),
]);
console.log('Verified the signed-out consumer account, registration and recovery routes and reviewed account assets for ' + revision);
