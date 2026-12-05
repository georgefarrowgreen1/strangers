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
  [admin, '/admin/admin.js', '9774cb8099699bb421bf94ccf2d62f4456a1b83d9504d59bfb3fd5ad4004d4ca'],
  [admin, '/admin/crm-account-support.js', '5d802273c944c96fc867b7f7d1403bf2c82a4271cf8a8dc1639b791538716abc'],
  [admin, '/admin/crm-account.css', 'ed96d88402422b1ddd44f5ae299fcfa164e53dce6a846190acaee748f904c647'],
  [admin, '/admin/settings.js', 'dd1ecd50c7e169c5145e68412211c60a01531eb514e4d6eb9e795a8fc5289a6b'],
  [admin, '/admin/wholesale-workspace.css', 'eae27a6d8d5102076e3e982d615d637ddd3a40b9db4fd69b6670590399d9e1fa'],
  [admin, '/admin/workspace-team.css', '08beff141d3c450f2b86de08dc83ad839178f4fa7868167e9a5ce5da67dffca2'],
  [staff, '/diary/logs.js', '31e78b56aca223d8a9d14d5e02647416047adb17c077bafd83f2bd66de07cf86'],
  [staff, '/diary/maintenance-workspace.js', 'edae37b245ced46163d2f5f868d98c4abc995642904a8c78f79e90f33869bc51'],
  [staff, '/diary/workspace-refinements.css', '96af0757fc5d259a990610099a5479c11261f36f50ad54e7003ab10854e17f87'],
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
  [staff, '/claude-shim.js', 'e26a55664b7ad5b5dba100f261231be21bd7ff69df8961ede31ab0f59e532f10'],
  [admin, '/admin/crm-account-directory.js', '26ec0af87fceafcbb3cf9aa3cc51c7e7d091dccf43a44f2172e4170e5f7f6d2e'],
  [admin, '/admin/quickbooks.js', '92f570622d91c9d69fb586f900835b454a034d8bd47c35fbff2259b322ff8197'],
  [staff, '/errors.js', 'c67accb420de7e2dcc80fd2ece0ea699973da0aaf32b524760aaf5b8040f31e8'],
  [rota, '/rota/rota.js', 'ee8ba45039cf5955e119bbb4aa2d54a948239118b0f3d0032735a4c3e6b9c29e'],
  [wholesale, '/wholesale/signin.js', '2d8723af074f406b19d63cc91167716c4126290d814854fe516ac8ac04e672be'],
  [retail, '/consumer-preview/assets/account-page.js', '4765eea6a214454e93ffd93aef5fbe699b48e3c62661129c6c8777660c8ad77a'],
  [admin, '/admin/consumer.js', '58eee0c57527a04bfb8498d007eb8bb133f7d11da9f3062f217bc1741a0fefdc'],
  [admin, '/admin/sickness.js', '0435265fe3ff51a0dbdce5fca5a2803e5bf474c846b2cc56528f771228d7d571'],
  [admin, '/admin/wholesale-invoices.js', 'ad83badc66e0db9c22bfcfa1c1f9ee70ecdec019c3d1de3072d28087756cd11d'],
  [admin, '/admin/wholesale.js', '770deacd6edf4dba44fb84a976254abe008714571b7aaaa913fd44ed9537421a'],
  [staff, '/diary/core.js', 'defd1530d0b9b2a9e591c77eeabe05155d0f19138009052964782efd95808b20'],
  [staff, '/diary/records.js', '1fbbce3029fb5bb07ab4f7084276b97e5e755ffb3183f1bf6cb740c35195bd47'],
  [staff, '/diary/today.js', '80ad5801474ddcceccbce0d52a2d12d7680e3341cd898a4624575af2a346215a'],
  [staff, '/diary/shell.js', '526f055fd0e0eb09a95745245bf71e95e16fa45933afeff1f6e25408118c2a8f'],
  [staff, '/orders/orders.js', '6b258dfd54e4b61cfb1c757bde1946da89df28319cf9ffa071f8cbaa6f69cf3a'],
  [rota, '/rota/planner.js', '29f28a0c5d6e6c8daf9b67cd25ef47567ec88ed709167528dc99a5dc8b9efe3d'],
  [wholesale, '/wholesale/wholesale.js', 'b74c87418e2f212fe3888730350ef5d7593591bf09d9eaa8a7dc93ef2972de74'],
  [retail, '/consumer-preview/assets/product-paths.js', 'b7c5a4acbcfd36fd5ddaba6c8d6906057e4be6be7c96f4d565c1d1a7c80ee7d0'],
  [retail, '/consumer-preview/assets/checkout.js', 'f0d88a97fea3c81fb0fc8b3cc344015b512ce023ae03090612383405b0ca71ba'],
  [retail, '/consumer-preview/assets/order-confirmation.js', '819d1e031e3d0c563cc29b82b4a96b36412fe295c1a935121d0b3e8079971967'],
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
console.log('Verified the reviewed Staff, Admin, Trade and retail assets and access boundaries for ' + revision);
