import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const admin = 'https://admin.staffstrangerscoffee.com';
const consumer = 'https://preview.staffstrangerscoffee.com';
const assets = [
  [
    "/_releases/94f804819903a36873b8/admin/admin.js",
    "c8b5ca9c73b804d5c7759e22698eaaf7fbe3e508aa9cfcf3f90545e428246931"
  ],
  [
    "/_releases/94f804819903a36873b8/admin/crm.js",
    "57a1a366733fc9fabe163002dead971cad134b34f364a99fecef1f31483773ea"
  ],
  [
    "/_releases/062b39ad04cd378b86f0/admin/crm.css",
    "0278ebb111c99ba55add6b08c19e853c52263accad789d23508a3f333a6e3fb7"
  ],
  [
    "/_releases/94f804819903a36873b8/admin/crm-account.js",
    "8d3147007567f5db3f6164b12e192710aae6acd3d764b20f05458d5330c06cdc"
  ],
  [
    "/_releases/94f804819903a36873b8/admin/settings.js",
    "f05a2b3e3fd1533797e511fc49106810b5885e71fd1c0d7d558bb83bb7fc267e"
  ],
  [
    "/_releases/94f804819903a36873b8/admin/wholesale.js",
    "9a3f3cbff57f1612e9b96711a0f6130f97264787bc9e817d951414cddeadbb00"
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
