import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';

const revision = process.argv[2];
assert.match(revision || '', /^[a-f0-9]{40}$/);
const staff = 'https://staffstrangerscoffee.com';
const rota = 'https://rota.staffstrangerscoffee.com';
const get = url => fetch(url, { redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(15000) });
const expectedGraph = '/_releases/15598603ea3229c05599';
const assets = [
  {
    path: '/rota/leave.js',
    versionedPath: expectedGraph + '/rota/leave.js',
    contentType: /javascript/,
    priorHash: '5473407e1e4f2badec28b835160ff7a2cd0d3b6cc094807f443f42b84b91f61d',
    rawHash: '74a9e06cd570074ff295f4f444f1e697a8bd03f86d238e1f2cf2abf37adc6a8e',
    versionedHash: '74a9e06cd570074ff295f4f444f1e697a8bd03f86d238e1f2cf2abf37adc6a8e',
  },
];

async function checkHolidayAssets() {
  const signIn = await get(staff + '/signin');
  assert.equal(signIn.status, 200);
  assert.match(signIn.headers.get('content-type') || '', /text\/html/);
  const html = await signIn.text();
  if (!html.includes('<meta name="sc-release" content="' + revision + '">')) return false;
  assert.ok(html.includes('"' + expectedGraph + '/signin.js"'), 'Expected the reviewed asset graph on Staff sign-in');

  for (const { path, versionedPath, contentType, priorHash, rawHash, versionedHash } of assets) {
    for (const [assetPath, hash] of [[path, rawHash], [versionedPath, versionedHash]]) {
      const url = rota + assetPath;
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
  verified = await checkHolidayAssets();
  if (verified) break;
  if (attempt < 7) await pause(10000);
}
assert.ok(verified, 'Staff sign-in and Rota holiday assets did not propagate within the release check window');

const home = await get(rota + '/');
assert.equal(home.status, 302);
assert.equal(new URL(home.headers.get('location'), rota).href, rota + '/signin');
await home.body?.cancel();

const holidayManagement = await get(rota + '/api/rota/leave/admin');
assert.equal(holidayManagement.status, 401);
await holidayManagement.body?.cancel();

console.log('Verified the reviewed Staff Rota holiday assets and sign-in boundary for ' + revision);
