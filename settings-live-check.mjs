import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

const admin = 'https://admin.staffstrangerscoffee.com';
const consumer = 'https://preview.staffstrangerscoffee.com';
const release = '/_releases/5e69045283db5f7d9564/admin/';
const read = url => fetch(url, {redirect: 'manual', signal: AbortSignal.timeout(15000)});

const assets = [
  [release + 'admin.js', 'e50f1a14fd77c6e1d2d40b0d3209f9234fffee114f69c27d1284b0b323dad35d'],
  [release + 'settings.js', 'a636dd5c9393c954314a04fc695d690360664ce0cbf98dd89519d567d75f2cfb'],
  [release + 'quickbooks.js', '9dc0ce79388fee8b1ea45b6dbb70c2c146f2ce888102c020835c6fe95b64f6c4'],
  [release + 'wholesale.js', '1e6101e49e4d15b41d2b29a1004d83495916592f5c8da78c1f8f5419932ea7b7'],
  ['/_releases/ddaa5d73bef33881b6d6/admin/settings.css', '91c31c96bcb5a8a86072fa6e87aec1a686a573068109991bb4c8a2a80b13e168'],
];
for (const [path, digest] of assets) {
  const response = await read(admin + path);
  assert.equal(response.status, 200, path);
  assert.match(response.headers.get('content-type') || '', path.endsWith('.js') ? /javascript/ : /text\/css/, path);
  const content = new Uint8Array(await response.arrayBuffer());
  assert.equal(createHash('sha256').update(content).digest('hex'), digest, path);
}
for (const path of ['/api/admin/settings/team', '/api/admin/consumer/settings', '/api/admin/crm/features']) {
  for (const [host, status] of [[admin, 401], [consumer, 404]]) {
    const response = await read(host + path);
    assert.equal(response.status, status, host + path);
    await response.body?.cancel();
  }
}
console.log('Production Admin Settings routes, responsive layout assets and authentication boundaries verified.');
