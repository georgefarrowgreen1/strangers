import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const revision = process.argv[2];
assert.match(revision || '', /^[a-f0-9]{40}$/);
const staff = 'https://staffstrangerscoffee.com';
const admin = 'https://admin.staffstrangerscoffee.com';
const rota = 'https://rota.staffstrangerscoffee.com';
const wholesale = 'https://strangerscoffee.trade';
const retail = 'https://preview.staffstrangerscoffee.com';
const get = url => fetch(url, { redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(15000) });
const homepage = await get(retail + '/');
assert.equal(homepage.status, 200);
const html = await homepage.text();
assert.ok(html.includes('<meta name="sc-release" content="' + revision + '">'));
const graph = html.match(/src="(\/_releases\/[a-f0-9]{20})\/consumer-preview\/assets\/app\.js"/)?.[1];
assert.ok(graph, 'Missing versioned storefront module');

const assets = [
  [admin, '/admin/admin.js', '1f46eb8ad5fa525510710ee03f34c259c1ab16e649a74250f506c4f34ee03dad'],
  [admin, '/admin/crm-account-support.js', '5d802273c944c96fc867b7f7d1403bf2c82a4271cf8a8dc1639b791538716abc'],
  [admin, '/admin/crm-account.css', 'ed96d88402422b1ddd44f5ae299fcfa164e53dce6a846190acaee748f904c647'],
  [admin, '/admin/settings.js', 'dd1ecd50c7e169c5145e68412211c60a01531eb514e4d6eb9e795a8fc5289a6b'],
  [admin, '/admin/wholesale-workspace.css', 'eae27a6d8d5102076e3e982d615d637ddd3a40b9db4fd69b6670590399d9e1fa'],
  [admin, '/admin/workspace-team.css', '08beff141d3c450f2b86de08dc83ad839178f4fa7868167e9a5ce5da67dffca2'],
  [staff, '/diary/logs.js', '31e78b56aca223d8a9d14d5e02647416047adb17c077bafd83f2bd66de07cf86'],
  [staff, '/diary/maintenance-workspace.js', 'edae37b245ced46163d2f5f868d98c4abc995642904a8c78f79e90f33869bc51'],
  [staff, '/diary/workspace-refinements.css', 'fb51cd9ba391300011ebd8ee8beafc85d059d42c4c1b783a0e20af8e1132c11d'],
  [rota, '/rota/leave.css', '41e5e6dfe9472e0c3efc036bccc1e9952631bf29d047debd483d2e5738aa92b1'],
  [rota, '/rota/leave.js', 'b7cc7aa0ebc023feaf4bbeccdf3142fe138677357f03dc32c316ad683ca7f649'],
  [rota, '/rota/rota.css', 'feacaa8c770a52430db81d1a5c6b082cbeb0f2b4ac2cc65bfaf6cf1d894b11e9'],
  [staff, '/shared/workspace-theme.css', '00e74e609318b9212e8ba5cb79f132e328c2be42930acde417bc405534dd593c'],
  [staff, '/diary/management.js', '17466f7212f55762ed2687e3b25cbc01984cf74cc08507e0105c2b4e28b63863'],
  [staff, '/shared/dispatch-queue.css', '4b7afd6fc2184dea4c9e4051c4a3211cc86db43219bbf2dd995e37ece2a74e6d'],
  [staff, '/shared/dispatch-queue.js', 'b8f2d0ccabc75f5cbafaa7f19b59e451f46b84c9c50d3304bc82cc56678436d4'],
  [admin, '/admin/quickbooks-history-checks.js', '5eb16f4d80b8fd4c01e8befa28e07d0cc70bd0e1929e1c2cc61de0044768df87'],
  [admin, '/admin/quickbooks-history-withheld.js', '8fa2caa2cafbfc81fab615876c34e4aa15e92ca53dd33054febd20482283ab38'],
  [admin, '/admin/quickbooks-history.js', '510be57a5ecac1dac15a3e1119e3df051dc3b46cdd335147be7234c59660d3d3'],
  [admin, '/admin/quickbooks-history.css', '0c3e2406ea382c080bac3eaa6617676643c43956a8d73cf03f2659edc5cc5223'],
  [staff, '/shared/core.js', 'afb6ae95760a0204d20384a67e3da7ef7aed8880654ed699db8be598994d5f0b'],
  [staff, '/claude-shim.js', '82eb4ce4dffc5295d83c2e6e4d993704a4b4bdf214f6342c362ed8775db882cf'],
  [admin, '/admin/crm-account-directory.js', '26ec0af87fceafcbb3cf9aa3cc51c7e7d091dccf43a44f2172e4170e5f7f6d2e'],
  [admin, '/admin/quickbooks.js', '92f570622d91c9d69fb586f900835b454a034d8bd47c35fbff2259b322ff8197'],
  [staff, '/errors.js', 'c67accb420de7e2dcc80fd2ece0ea699973da0aaf32b524760aaf5b8040f31e8'],
  [rota, '/rota/rota.js', '33a25639e4be164e442e4a449daa2e2ed105aef6805844f9753ebddb039f0a3d'],
  [wholesale, '/wholesale/signin.js', '2d8723af074f406b19d63cc91167716c4126290d814854fe516ac8ac04e672be'],
  [retail, '/consumer-preview/assets/account-page.js', '4765eea6a214454e93ffd93aef5fbe699b48e3c62661129c6c8777660c8ad77a'],
];
for (const [origin, path, hash] of assets) {
  for (const prefix of ['', graph]) {
    const response = await get(origin + prefix + path);
    assert.equal(response.status, 200, origin + prefix + path);
    assert.match(response.headers.get('content-type') || '', path.endsWith('.css') ? /text\/css/ : /javascript/, path);
    assert.equal(createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex'), hash, origin + prefix + path);
  }
}
const session = await get(admin + '/api/auth/me');
assert.equal(session.status, 200);
assert.equal((await session.json()).user, null);
const signIn = await get(wholesale + '/signin');
assert.equal(signIn.status, 200);
assert.equal(signIn.headers.get('referrer-policy'), 'no-referrer');
await signIn.body?.cancel();
for (const [origin, path, status] of [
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
console.log('Verified the reviewed Admin, Diary and Rota assets and existing production access boundaries for ' + revision);
