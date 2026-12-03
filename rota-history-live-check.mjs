import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const hosts = { rota: 'https://rota.staffstrangerscoffee.com', admin: 'https://admin.staffstrangerscoffee.com', retail: 'https://preview.staffstrangerscoffee.com' };
const assets = [
  [
    "rota",
    "/_releases/9dd39b8711760fb2f9b2/rota/planner.js",
    "fdeddb41fc68182953396be94e5fdd43aa1d9d4c9cf2d5d64c23a2f449f8a0fd"
  ],
  [
    "rota",
    "/_releases/9dd39b8711760fb2f9b2/rota/rota.js",
    "51a617b2870d32da164e5e4f839e37041c0b46bfa5719a43f96755a1d3e53d49"
  ],
  [
    "rota",
    "/_releases/9ac75b14ddcc27c31a36/rota/planner.css",
    "d2308c81217a6bb2ffcf588ff49161e2cd540867cf85568516cec960446007b5"
  ],
  [
    "rota",
    "/_releases/2f17cd6b933f1e3c47a2/rota/rota.css",
    "2149855d629a79cc466b3e06cabeaf2d87804fd1ce1a2bd73d5ce36222ce2ea9"
  ],
  [
    "admin",
    "/_releases/9dd39b8711760fb2f9b2/admin/quickbooks-history.js",
    "b38d97a1fb16fb7b5817e8c075656a9b336d321a80f8d92e950f02eb03d91d32"
  ]
];
const fetchPublic = url => fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(15000), headers: { 'user-agent': 'Strangers release verification', 'cache-control': 'no-cache' } });
for (const [host, path, digest] of assets) {
  const r = await fetchPublic(hosts[host] + path);
  assert.equal(r.status, 200, path);
  assert.equal(createHash('sha256').update(new Uint8Array(await r.arrayBuffer())).digest('hex'), digest, path);
}
for (const [host,path] of [['rota','/api/rota/week'],['admin','/api/admin/wholesale/quickbooks/history?environment=production']]) {
  assert.equal((await fetchPublic(hosts[host]+path)).status, 401, path);
  assert.equal((await fetchPublic(hosts.retail+path)).status, 404, path);
}
console.log('Verified deployed rota and Admin assets and both privileges on staff and retail hosts.');
