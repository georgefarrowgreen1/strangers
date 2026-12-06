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
  [admin, '/admin/admin.css', '0a91dec4e7638c8707980ffec9ee9d9701a01b9351453c89ba02645f39b25a82'],
  [admin, '/admin/admin.js', '5a559e539517467593ae76f2b543b58dcc07645bba46fecbcd8d17b2c5d3686d'],
  [admin, '/admin/crm-account-support.js', '072937bba5a1d5bab3f1c77386d024cc32ae018955b431ad1b2723135cdfd20d'],
  [admin, '/admin/crm-account.css', '2ddf7583effa38445acba3da19cdd81b1675029ce9e38d0b509b972a0032ebeb'],
  [admin, '/admin/settings.js', 'dd1ecd50c7e169c5145e68412211c60a01531eb514e4d6eb9e795a8fc5289a6b'],
  [admin, '/admin/wholesale-workspace.css', 'ab4790c391a8d4794343b15184fe9fd2f491593f6241003fb3cd02cc4480c0d5'],
  [admin, '/admin/workspace-team.css', '9779749da34e56a09ee8d6a2e6ad630f41a27211a3dcca2cf01808385419007a'],
  [staff, '/diary/logs.js', '6e4b29dee05e4e54218787e2b8a93e6b14eee1278f26e3b568a5bc79fbee64be'],
  [staff, '/diary/maintenance-workspace.js', 'edae37b245ced46163d2f5f868d98c4abc995642904a8c78f79e90f33869bc51'],
  [staff, '/diary/workspace-refinements.css', '96af0757fc5d259a990610099a5479c11261f36f50ad54e7003ab10854e17f87'],
  [rota, '/rota/leave.css', '41e5e6dfe9472e0c3efc036bccc1e9952631bf29d047debd483d2e5738aa92b1'],
  [rota, '/rota/leave.js', 'a727fc37a47414da161358918882b59de6f188458b9f107449534c7bbd3bba0c'],
  [rota, '/rota/rota.css', '461bf01774964f3678fd8ed8e5f1e807bb45c19152421e5e6f9047ea59ce7082'],
  [staff, '/shared/workspace-theme.css', '00e74e609318b9212e8ba5cb79f132e328c2be42930acde417bc405534dd593c'],
  [staff, '/diary/management.js', '17466f7212f55762ed2687e3b25cbc01984cf74cc08507e0105c2b4e28b63863'],
  [staff, '/shared/dispatch-queue.css', '4b7afd6fc2184dea4c9e4051c4a3211cc86db43219bbf2dd995e37ece2a74e6d'],
  [staff, '/shared/dispatch-queue.js', 'b8f2d0ccabc75f5cbafaa7f19b59e451f46b84c9c50d3304bc82cc56678436d4'],
  [admin, '/admin/quickbooks-history-checks.js', '5eb16f4d80b8fd4c01e8befa28e07d0cc70bd0e1929e1c2cc61de0044768df87'],
  [admin, '/admin/quickbooks-history-withheld.js', '8fa2caa2cafbfc81fab615876c34e4aa15e92ca53dd33054febd20482283ab38'],
  [admin, '/admin/quickbooks-history.js', '510be57a5ecac1dac15a3e1119e3df051dc3b46cdd335147be7234c59660d3d3'],
  [admin, '/admin/quickbooks-history.css', '0c3e2406ea382c080bac3eaa6617676643c43956a8d73cf03f2659edc5cc5223'],
  [staff, '/shared/core.js', 'afb6ae95760a0204d20384a67e3da7ef7aed8880654ed699db8be598994d5f0b'],
  [staff, '/claude-shim.js', '1096e77b1f2bc3e5a9c7f493b3ac38cc2f400af1bf0ec0bc4df01ef7323799e6'],
  [admin, '/admin/crm-account-directory.js', '26ec0af87fceafcbb3cf9aa3cc51c7e7d091dccf43a44f2172e4170e5f7f6d2e'],
  [admin, '/admin/quickbooks.js', '92f570622d91c9d69fb586f900835b454a034d8bd47c35fbff2259b322ff8197'],
  [staff, '/errors.js', 'c67accb420de7e2dcc80fd2ece0ea699973da0aaf32b524760aaf5b8040f31e8'],
  [rota, '/rota/rota.js', '1d7057cb7561d04f6af8a7043a5f11f69ef712afc3ed90c0ea84520ab7ecaebf'],
  [wholesale, '/wholesale/signin.js', '2d8723af074f406b19d63cc91167716c4126290d814854fe516ac8ac04e672be'],
  [retail, '/consumer-preview/assets/account-page.js', '4765eea6a214454e93ffd93aef5fbe699b48e3c62661129c6c8777660c8ad77a'],
  [admin, '/admin/consumer.js', '58eee0c57527a04bfb8498d007eb8bb133f7d11da9f3062f217bc1741a0fefdc'],
  [admin, '/admin/sickness.js', '0435265fe3ff51a0dbdce5fca5a2803e5bf474c846b2cc56528f771228d7d571'],
  [admin, '/admin/wholesale-invoices.js', 'ad83badc66e0db9c22bfcfa1c1f9ee70ecdec019c3d1de3072d28087756cd11d'],
  [admin, '/admin/wholesale.js', '799536d59a9d7fd3a4b34920de496b1937b85f3dc370610b392ae014121229b6'],
  [staff, '/diary/core.js', '6bb70b4bd3fe7f04426b3a601fb284928a533789321958509977d6e36611856b'],
  [staff, '/diary/records.js', '0e76c1daa414496aa8401186d92de2083922c59d4f7c191fa670a65d26b69bf1'],
  [staff, '/diary/today.js', '6746c9b721da1bba72d05067651cd0c592198417692511a81dc9d08107d52efe'],
  [staff, '/diary/shell.js', '31f16fbcdfa17f22c1f94c3cc79cb3a9ef61688b29fd4bc8a2ba3cf4a8d0c56c'],
  [staff, '/orders/orders.js', '31d42883613f43865e6c7e101b45c36ce3ac42bea72cb5ac8a6a02072fecf239'],
  [rota, '/rota/planner.js', '5dff78eac127f4e5a3c0ef93cea53a8f7645a59b7aa4007f7ebbc9edf64a68a3'],
  [wholesale, '/wholesale/wholesale.js', 'd6687a9aca44abe6622c7df24c6396fbeea39616c7ba681dad08fbf90c0770ef'],
  [retail, '/consumer-preview/assets/product-paths.js', 'b7c5a4acbcfd36fd5ddaba6c8d6906057e4be6be7c96f4d565c1d1a7c80ee7d0'],
  [retail, '/consumer-preview/assets/checkout.js', 'f0d88a97fea3c81fb0fc8b3cc344015b512ce023ae03090612383405b0ca71ba'],
  [retail, '/consumer-preview/assets/order-confirmation.js', '819d1e031e3d0c563cc29b82b4a96b36412fe295c1a935121d0b3e8079971967'],
  [staff, '/diary/reports.js', '9548d8c9ead94d5484f6e6ed5327a312c2816192af850f3d236f8ee853aa0f7e'],
  [staff, '/diary/week.js', '6d651842237431c1e22ed943ab9bc357f6e63317a25c094827f8d4305b970a0f'],
  [retail, '/consumer-preview/assets/checkout-page.js', 'cb42c76b12c3c8f3c1775bf87c44d8ddb8f93fdd5010c2772f92533a9e384fb9'],
  [retail, '/consumer-preview/assets/contact.js', '5b4eabd7669bf7677cfa892c79af62bd49d2907ac33dabbb30e7419301e60528'],
  [admin, '/admin/crm-account.js', '4e1a9e3465ab099b8d19dbb8d01b20fb12c35fb0bc5aca48fece8024a58c012d'],
  [admin, '/admin/crm.css', 'e72fc6a69e40b1c7ea47c949261249688a24c8cddfa8a4bf7820147ccfdaad7c'],
  [retail, '/consumer-preview/assets/app.js', '7e20aaff4a7b8563350a02a6a6f6accf67fbebdf67e2e83c43dc6dccc313e790'],
  [admin, '/admin/crm-account-billing.js', '0edb32fc9736a37ca566a029b3b3692fc65822a467dd510041c5a1ab6c60654f'],
  [retail, '/consumer-preview/assets/account.js', 'f2df3f786b3cf639f7d72e01cb1a1a3b98bd4ac4ba896598e646d61a02f732d6'],
  [wholesale, '/wholesale/wholesale.css', 'd6d01082c547dd22ce3b72ab2f4db26a7e2acc21694f6c06322038fad4e9a511'],
  [retail, '/consumer-preview/assets/style.css', 'fe534680221d3be55ad89f65861b87bb6b3ad12fe47032ebbc6ae6fc06c24dd8'],
  [admin, '/admin/wholesale-insights.css', 'f37b7d834df0839685c78d515037cc4be1a708790cef7d847fca14c0dd6a9e3b'],
  [admin, '/admin/wholesale-insights.js', 'd2e86b71d36187db9194e267789b8896df3063eb8119f1e5ead6d3b433463cd9'],
  [staff, '/ui.css', '4bee11cf2722e2de768e5548bc59751101a7e66b48feffa7485e4423125ec4c9'],
];
// The asset build pins this module's root-relative CSV import to the same versioned graph.
const versionedHashes = { '/admin/wholesale-insights.js': '430b8b6fb4a38f19d08e352f10771a2358ccd8810fca6b35e3104cfc4067aea9' };
for (const [origin, path, hash] of assets) {
  for (const prefix of ['', graph]) {
    const response = await get(origin + prefix + path);
    assert.equal(response.status, 200, origin + prefix + path);
    assert.match(response.headers.get('content-type') || '', path.endsWith('.css') ? /text\/css/ : /javascript/, path);
    assert.equal(createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex'), (prefix && versionedHashes[path]) || hash, origin + prefix + path);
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
