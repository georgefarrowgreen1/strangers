import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const hosts = { rota: 'https://rota.staffstrangerscoffee.com', admin: 'https://admin.staffstrangerscoffee.com', retail: 'https://preview.staffstrangerscoffee.com' };
const assets = [
  [
    "rota",
    "/_releases/3a07b58e8e75a88329c9/rota/planner.js",
    "12ef88f8edaf7611adb280a2cdb6a160730ce64dfc271e593d88c4f878c97b4e"
  ],
  [
    "rota",
    "/_releases/3a07b58e8e75a88329c9/rota/move-impact.js",
    "10ccc1dc932cd772d4581da2a5596870f885ade11c474c3f7b46e100f6368720"
  ],
  [
    "rota",
    "/_releases/3a07b58e8e75a88329c9/rota/staffing.js",
    "f0e754acbb971c5063c9a772471bd3bd65e6bbe896ddc07c98402698911c40d7"
  ],
  [
    "rota",
    "/_releases/3a07b58e8e75a88329c9/rota/rota.js",
    "cdfea8dbd7892d200aeca2baf9b6ddff37e6d038d26615375c42aadb6b43d78d"
  ],
  [
    "rota",
    "/_releases/9a081e5a451298c40a75/rota/planner.css",
    "2d24d6ba5913e51c7f5f43460b617fb312a5957f09d9d9b8027e359197240ca9"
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
console.log('Verified the production rota planner, move preview, staffing rules and styles, plus the protected staff and retail routes.');
