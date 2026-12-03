import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const admin = 'https://admin.staffstrangerscoffee.com';
const consumer = 'https://preview.staffstrangerscoffee.com';
const assets = [
  [
    "/_releases/375173b710dee3686a5c/admin/crm-account.js",
    "c574cbab171441f1cf48190c7163334e6aab1485892c6ca028b6012c32bc9013"
  ],
  [
    "/_releases/334f6826de1901a9a438/admin/crm-account.css",
    "5b7b7da8c66ac9854c6cdb478cd0dca85dbaa3f063cd4739a989da0fbf8b64a7"
  ],
  [
    "/_releases/375173b710dee3686a5c/admin/crm.js",
    "3c482797c8fb5109897a61701a8fe981090e00d74756856bebd0e902b5097352"
  ]
];
for (const [path, expected] of assets) {
  const response = await fetch(admin + path, {redirect:'manual',signal:AbortSignal.timeout(15000)});
  assert.equal(response.status, 200, path);
  assert.match(response.headers.get('content-type') || '', path.endsWith('.js') ? /javascript/ : /text\/css/);
  assert.equal(createHash('sha256').update(new Uint8Array(await response.arrayBuffer())).digest('hex'), expected, path);
}
for (const [origin, expected] of [[admin,401],[consumer,404]]) {
  for (const path of ['/api/admin/crm/features','/api/admin/crm/customers/wholesale%3Arelease-check/account']) {
    const response = await fetch(origin + path, {redirect:'manual',signal:AbortSignal.timeout(15000)});
    assert.equal(response.status, expected, origin + path);
    await response.body?.cancel();
  }
}
console.log('Verified the production CRM assets and unauthenticated access boundaries.');
