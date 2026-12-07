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
const expectedGraph = '/_releases/81989401e6548f3f3504';
const buyerScript = '/wholesale/wholesale.js';
const priorHash = 'fc5ed6ebd3a797c60a2b94354e74d891d5d157cf0db436d37270670266199a10';
const rawHash = 'b819777a4f6ca2062c7de932781c44ec91b3509b8537d7724a129b0d1e28bfc7';
const versionedHash = 'b819777a4f6ca2062c7de932781c44ec91b3509b8537d7724a129b0d1e28bfc7';
async function checkBuyerScript() {
  const page = await get(wholesale + '/signin');
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type') || '', /text\/html/);
  assert.equal(page.headers.get('referrer-policy'), 'no-referrer');
  const html = await page.text();
  if (!html.includes('<meta name="sc-release" content="' + revision + '">')) return false;
  assert.ok(html.includes('"' + expectedGraph + '/wholesale/signin.js"'), 'Expected the reviewed Wholesale asset graph on sign-in');
  for (const [prefix, hash] of [['', rawHash], [expectedGraph, versionedHash]]) {
    const url = wholesale + prefix + buyerScript;
    const response = await get(url);
    if (prefix && response.status === 404) {
      await response.body?.cancel();
      return false;
    }
    assert.equal(response.status, 200, url);
    assert.match(response.headers.get('content-type') || '', /javascript/, url);
    const actual = createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex');
    if (!prefix && actual !== hash && actual === priorHash) return false;
    assert.equal(actual, hash, url);
  }
  return true;
}

let verified = false;
for (let attempt = 0; attempt < 6; attempt++) {
  verified = await checkBuyerScript();
  if (verified) break;
  if (attempt < 5) await pause(5000);
}
assert.ok(verified, 'Wholesale sign-in and buyer script did not propagate within the release check window');

const session = await get(admin + '/api/auth/me');
assert.equal(session.status, 200);
assert.equal((await session.json()).user, null);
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
  [wholesale, '/api/wholesale/orders/repeat', 401],
  [retail, '/api/wholesale/orders/repeat', 404],
  [staff, '/api/wholesale/orders/repeat', 401],
  [admin, '/api/wholesale/orders/repeat', 401],
  [admin, '/api/admin/wholesale/quickbooks/history/progress?environment=production', 401],
  [retail, '/api/admin/wholesale/quickbooks/history/progress?environment=production', 404],
]) {
  const response = await get(origin + path);
  assert.equal(response.status, status, origin + path);
  await response.body?.cancel();
}
console.log('Verified the reviewed Wholesale buyer script and access boundaries for ' + revision);
