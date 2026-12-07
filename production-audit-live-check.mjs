import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';

const revision = process.argv[2];
assert.match(revision || '', /^[a-f0-9]{40}$/);
const staff = 'https://staffstrangerscoffee.com';
const admin = 'https://admin.staffstrangerscoffee.com';
const wholesale = 'https://strangerscoffee.trade';
const retail = 'https://preview.staffstrangerscoffee.com';
const get = url => fetch(url, { redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(15000) });
const expectedGraph = '/_releases/4525e8a3b290f2e4a7e2';
const assets = [
  ['contact.js', /javascript/,
    '5b4eabd7669bf7677cfa892c79af62bd49d2907ac33dabbb30e7419301e60528',
    '1cf53a0e38d88d580e77c099a7d313c2bb16b17da1bb261ad19122bb30d77a7b'],
  ['style.css', /text\/css/,
    '96f0e235cfbe17df20d589e98c6d729e6ba1f2559ed018de5a83f062428cb390',
    '471ebf026f69d5501737eb4f32db839b9303b022afec7aba01906613b848b49c'],
];

async function checkContact() {
  const page = await get(retail + '/contact/');
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type') || '', /text\/html/);
  const html = await page.text();
  if (!html.includes('<meta name="sc-release" content="' + revision + '">')) return false;
  for (const [file, type, previousHash, hash] of assets) {
    const path = '/consumer-preview/assets/' + file;
    assert.ok(html.includes('"' + expectedGraph + path + '"'), 'Expected versioned ' + file + ' on Contact');
    for (const prefix of ['', expectedGraph]) {
      const url = retail + prefix + path;
      const response = await get(url);
      if (prefix && response.status === 404) {
        await response.body?.cancel();
        return false;
      }
      assert.equal(response.status, 200, url);
      assert.match(response.headers.get('content-type') || '', type, url);
      const actual = createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex');
      if (actual !== hash && actual === previousHash) return false;
      assert.equal(actual, hash, url);
    }
  }
  return true;
}

let verified = false;
for (let attempt = 0; attempt < 6; attempt++) {
  verified = await checkContact();
  if (verified) break;
  if (attempt < 5) await pause(5000);
}
assert.ok(verified, 'Contact page and assets did not propagate within the release check window');

const session = await get(admin + '/api/auth/me');
assert.equal(session.status, 200);
assert.equal((await session.json()).user, null);
const signIn = await get(wholesale + '/signin');
assert.equal(signIn.status, 200);
assert.equal(signIn.headers.get('referrer-policy'), 'no-referrer');
await signIn.body?.cancel();
for (const [origin, path, status] of [
  [retail, '/api/retail/support', 405],
  [staff, '/api/retail/support', 404],
  [admin, '/api/retail/support', 404],
  [wholesale, '/api/retail/support', 404],
  [admin, '/api/changes', 401],
  [admin, '/api/admin/wholesale/quickbooks/history/reliability?environment=production', 401],
  [retail, '/api/admin/wholesale/quickbooks/history/reliability?environment=production', 404],
  [admin, '/api/admin/wholesale/quickbooks/history/withheld?environment=production', 401],
  [wholesale, '/api/admin/wholesale/quickbooks/history/withheld?environment=production', 404],
  [retail, '/api/admin/wholesale/quickbooks/history/withheld?environment=production', 404],
  [admin, '/api/admin/wholesale/quickbooks/history/aliases?environment=production', 401],
  [wholesale, '/api/admin/wholesale/quickbooks/history/aliases?environment=production', 404],
  [admin, '/api/admin/wholesale/quickbooks/history/matches?environment=production', 401],
  [retail, '/api/admin/wholesale/quickbooks/history/matches?environment=production', 404],
  [wholesale, '/api/wholesale/orders/repeat', 401], [retail, '/api/wholesale/orders/repeat', 404],
  [admin, '/api/admin/wholesale/quickbooks/history/progress?environment=production', 401],
  [retail, '/api/admin/wholesale/quickbooks/history/progress?environment=production', 404],
]) {
  const response = await get(origin + path);
  assert.equal(response.status, status, origin + path);
  await response.body?.cancel();
}
console.log('Verified the reviewed Contact assets and access boundaries for ' + revision);
