import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const commit = process.argv[2];
assert.match(commit || '', /^[0-9a-f]{40}$/);
const admin = 'https://admin.staffstrangerscoffee.com';
const retail = 'https://preview.staffstrangerscoffee.com';
const assets = [
  ['quickbooks-history.js','45232330ed76fbc6e6ce663e63048e7ff0b605189385d58dfd07e6bf8368ada5',/javascript/,'data-qh-phase'],
  ['quickbooks-history.css','6c1696c99dbdd8953763052381ea4fe18a0424ce003e67314012de475d681c51',/text\/css/,'qb-history-live'],
];
const fetchPublic = url => fetch(url, { redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(15000) });

const page = await fetchPublic('https://staffstrangerscoffee.com/signin');
assert.equal(page.status, 200);
const html = await page.text();
assert.ok(html.includes(`<meta name="sc-release" content="${commit}">`));
const currentAssets = html.match(/src="(\/_releases\/[0-9a-f]{20})\/signin\.js"/);
assert.ok(currentAssets, 'Expected the current sign-in asset directory');

for (const [file,hash,type,marker] of assets) {
  for (const prefix of ['',currentAssets[1]]) {
    const path=prefix+'/admin/'+file;
    const asset=await fetchPublic(admin+path);
    assert.equal(asset.status,200,path);
    assert.match(asset.headers.get('content-type') || '',type);
    const body=Buffer.from(await asset.arrayBuffer());
    assert.equal(createHash('sha256').update(body).digest('hex'),hash,path);
    assert.ok(body.includes(marker),path);
  }
}

for (const path of [
  '/api/admin/wholesale/quickbooks/history?environment=production',
  '/api/admin/wholesale/quickbooks/history/matches?environment=production',
  '/api/admin/wholesale/quickbooks/history/progress?environment=production',
]) {
  for (const [origin, status] of [[admin, 401], [retail, 404]]) {
    const response = await fetchPublic(origin + path);
    assert.equal(response.status, status, origin + path);
    await response.body?.cancel();
  }
}

console.log('Verified the deployed Automatic history control, database-backed Admin access and retail access boundaries.');
