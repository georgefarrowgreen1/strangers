import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

const admin = 'https://admin.staffstrangerscoffee.com';
const consumer = 'https://preview.staffstrangerscoffee.com';
const release = '/_releases/cb106915b12f52116c86/admin/';
const read = url => fetch(url, {redirect: 'manual', signal: AbortSignal.timeout(15000)});

const assets = [
  [release + 'admin.js', '4fddb4199c1874fc721964163e32c4dcf4a24376525d76e26f74127580f317c4'],
  [release + 'settings.js', '3152c3ebfde3bda56b8990805b6d899381991de408c98499163779423abb3693'],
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
