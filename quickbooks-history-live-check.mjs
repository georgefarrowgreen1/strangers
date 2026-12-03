import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const commit = process.argv[2];
assert.match(commit || '', /^[0-9a-f]{40}$/);
const admin = 'https://admin.staffstrangerscoffee.com';
const retail = 'https://preview.staffstrangerscoffee.com';
const expectedHistoryHash = '9d9ebe40169419d9be5a82630b263f9115fa9a3f3afd5a8155a02520d950ff32';
const fetchPublic = url => fetch(url, { redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(15000) });

const page = await fetchPublic('https://staffstrangerscoffee.com/signin');
assert.equal(page.status, 200);
const html = await page.text();
assert.ok(html.includes(`<meta name="sc-release" content="${commit}">`));
const currentAssets = html.match(/src="(\/_releases\/[0-9a-f]{20})\/signin\.js"/);
assert.ok(currentAssets, 'Expected the current sign-in asset directory');

for (const path of ['/admin/quickbooks-history.js', currentAssets[1] + '/admin/quickbooks-history.js']) {
  const asset = await fetchPublic(admin + path);
  assert.equal(asset.status, 200, path);
  assert.match(asset.headers.get('content-type') || '', /javascript/i);
  const body = Buffer.from(await asset.arrayBuffer());
  assert.equal(createHash('sha256').update(body).digest('hex'), expectedHistoryHash, path);
  assert.ok(body.includes('qbAutoTitle') && body.includes('Automatic history'));
}

for (const path of [
  '/api/admin/wholesale/quickbooks/history?environment=production',
  '/api/admin/wholesale/quickbooks/history/matches?environment=production',
]) {
  for (const [origin, status] of [[admin, 401], [retail, 404]]) {
    const response = await fetchPublic(origin + path);
    assert.equal(response.status, status, origin + path);
    await response.body?.cancel();
  }
}

console.log('Verified the deployed Automatic history control, database-backed Admin access and retail access boundaries.');
