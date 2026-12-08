import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';

const revision = process.argv[2];
assert.match(revision ?? '', /^[a-f0-9]{40}$/, 'Pass the merged application SHA.');
const admin = 'https://admin.staffstrangerscoffee.com';
const staff = 'https://staffstrangerscoffee.com';
const preview = 'https://preview.staffstrangerscoffee.com';
const wholesale = '/api/admin/wholesale';
const marker = '<meta name="sc-release" content="' + revision + '">';
const expectedAssets = [
  ['/admin/wholesale.js', 'd35393e88a7cb41a96d811084af38bb91c8994a37fabd1431a93682aef8c69fa'],
  ['/_releases/fc7cf3d893d5ffe7801a/admin/wholesale.js', 'd35393e88a7cb41a96d811084af38bb91c8994a37fabd1431a93682aef8c69fa'],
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
    assert.match(response.headers.get('content-type') ?? '', /javascript/, path);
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
assert.ok(verified, 'The Staff sign-in revision and reviewed raw and immutable Admin wholesale script did not propagate within the release check window.');
const signedOut = {'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store'};
await Promise.all([
  checkBoundary(admin, '/', 302, {location: '/signin'}),
  checkBoundary(admin, '/signin', 302, {location: staff + '/signin?next=' + encodeURIComponent(admin + '/')}),
  checkBoundary(admin, wholesale, 401, signedOut),
  checkBoundary(admin, wholesale + '/orders', 401, signedOut),
  checkBoundary(preview, wholesale, 404),
  checkBoundary(preview, wholesale + '/orders', 404),
]);
console.log('Verified the Staff sign-in revision, Admin wholesale script, and signed-out Admin and wholesale order routes for ' + revision);
