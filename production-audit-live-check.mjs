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
assert.equal(graph, '/_releases/3b5248e71f8b98b26f2c', 'Expected the reviewed storefront asset graph');

const assets = [
  [admin, '/admin/admin.css', 'df15a4c5c8100fa0f7d36a747dfb3cfb758f2c391526ca73f4492b39d93bb78a'],
  [admin, '/admin/admin.js', '6afdef032bacf87982318681c8c0febe4b41b7c728b846c199f070fa2e0b1f19'],
  [admin, '/admin/consumer.js', '58eee0c57527a04bfb8498d007eb8bb133f7d11da9f3062f217bc1741a0fefdc'],
  [admin, '/admin/crm-account-billing.js', '0edb32fc9736a37ca566a029b3b3692fc65822a467dd510041c5a1ab6c60654f'],
  [admin, '/admin/crm-account-consolidation.css', '16d343d83f6bc24f0c92bf558f4cd7a39472f1ec9f54ad3848c70338818e1f56'],
  [admin, '/admin/crm-account-directory.js', '26ec0af87fceafcbb3cf9aa3cc51c7e7d091dccf43a44f2172e4170e5f7f6d2e'],
  [admin, '/admin/crm-account-support.js', '072937bba5a1d5bab3f1c77386d024cc32ae018955b431ad1b2723135cdfd20d'],
  [admin, '/admin/crm-account.css', '2ddf7583effa38445acba3da19cdd81b1675029ce9e38d0b509b972a0032ebeb'],
  [admin, '/admin/crm-account.js', '4e1a9e3465ab099b8d19dbb8d01b20fb12c35fb0bc5aca48fece8024a58c012d'],
  [admin, '/admin/crm.css', 'fc12fd6562353ba8c8ff9f51d20fc55c292559698661cc04f909fe54f72a561e'],
  [admin, '/admin/crm.js', '4ae170a015d054f6b1513aadd4b3ca87500ec642671e538bf43ce1fea48c3c0b'],
  [admin, '/admin/overview.css', '871cf2a33a8fcf77b3af84af5a2069240bce0c01c0322f74d4c1602cfbcdd2e0'],
  [admin, '/admin/quickbooks-history-checks.js', '5eb16f4d80b8fd4c01e8befa28e07d0cc70bd0e1929e1c2cc61de0044768df87'],
  [admin, '/admin/quickbooks-history-withheld.js', '8fa2caa2cafbfc81fab615876c34e4aa15e92ca53dd33054febd20482283ab38'],
  [admin, '/admin/quickbooks-history.css', '0c3e2406ea382c080bac3eaa6617676643c43956a8d73cf03f2659edc5cc5223'],
  [admin, '/admin/quickbooks-history.js', '510be57a5ecac1dac15a3e1119e3df051dc3b46cdd335147be7234c59660d3d3'],
  [admin, '/admin/quickbooks.js', '92f570622d91c9d69fb586f900835b454a034d8bd47c35fbff2259b322ff8197'],
  [admin, '/admin/settings.css', 'ebe98f21aee2e2418df7a80dadd565b1e111f5702dc24a97926bd94bae5fcf2b'],
  [admin, '/admin/settings.js', '8bc7eb4c3a3af91d1d7be7263bdbbd042f641ebb8e878bf79ccdc4114c77015b'],
  [admin, '/admin/sickness.js', '0435265fe3ff51a0dbdce5fca5a2803e5bf474c846b2cc56528f771228d7d571'],
  [admin, '/admin/wholesale-insights.css', 'f37b7d834df0839685c78d515037cc4be1a708790cef7d847fca14c0dd6a9e3b'],
  [admin, '/admin/wholesale-insights.js', 'd2e86b71d36187db9194e267789b8896df3063eb8119f1e5ead6d3b433463cd9', '70430aba98d73a585b8413e7d8f7a199daa39e2042b501b068b88fac4c1f6e19'],
  [admin, '/admin/wholesale-invoices.js', 'ad83badc66e0db9c22bfcfa1c1f9ee70ecdec019c3d1de3072d28087756cd11d'],
  [admin, '/admin/wholesale-workspace.css', 'ab4790c391a8d4794343b15184fe9fd2f491593f6241003fb3cd02cc4480c0d5'],
  [admin, '/admin/wholesale.js', '799536d59a9d7fd3a4b34920de496b1937b85f3dc370610b392ae014121229b6'],
  [admin, '/admin/workspace-team.css', 'd3442ef9f887ce70749e446338675e7f8e8869bc8a855b8ce0ffdf7ec6c3ccb7'],
  [retail, '/consumer-preview/assets/account-page.js', '4765eea6a214454e93ffd93aef5fbe699b48e3c62661129c6c8777660c8ad77a'],
  [retail, '/consumer-preview/assets/account.css', 'faf5b33a3766c2fb95bfc6aba1bd3f0ac4d8fb69a4b977e00ec3624b934833fe'],
  [retail, '/consumer-preview/assets/account.js', '6273cc20886d27444ec4e9ec87c6122fe43a700b83dc2bc793b1a18bab1b9ee3'],
  [retail, '/consumer-preview/assets/app.js', '86a9895839290254d9de11d4888edd86e98ed1c299e978cfb873473577ef7746'],
  [retail, '/consumer-preview/assets/availability.js', '0a3976935347b39cb630a23491cc63aab2cd456810fe8fc208ce89b1b60b76dc'],
  [retail, '/consumer-preview/assets/checkout-page.js', 'f003f70098576b97e10a398b2ef8bda8cd9bb97d19a140ce9842ebb081ff48b5'],
  [retail, '/consumer-preview/assets/checkout.css', '1eade89b1a9fc6698d795a0637f49feff889eaa6e299bd4d7436546b80f7be56'],
  [retail, '/consumer-preview/assets/checkout.js', 'e70e6291b4dfcdfea3b96fce8d9e142dbd022959671aedab48c01ea65cf288e0'],
  [retail, '/consumer-preview/assets/collection.js', '79de352485026d8e161b04ed80eed7648ff13a781fc9d1e0720e5bb1fa4b959b'],
  [retail, '/consumer-preview/assets/contact.js', '5b4eabd7669bf7677cfa892c79af62bd49d2907ac33dabbb30e7419301e60528'],
  [retail, '/consumer-preview/assets/editor-render.css', '392fb0ceb105c824a4808a2108559ee91256897f4c52059387f31ef29e925e71'],
  [retail, '/consumer-preview/assets/finder.js', 'b22e2dbf60f19775d3848437849d9ec21172a3685df455a97ab4f71d2729d4d7'],
  [retail, '/consumer-preview/assets/home.css', '3bedaa8768ed4b7da358976814f18ba5cbe61e944f4e8988357a770e59ab347a'],
  [retail, '/consumer-preview/assets/order-confirmation.js', '819d1e031e3d0c563cc29b82b4a96b36412fe295c1a935121d0b3e8079971967'],
  [retail, '/consumer-preview/assets/product-page.css', '54532818d875cc906f020479915a80ce255d6bb8aa3a2a5b592198c5131d0ed4'],
  [retail, '/consumer-preview/assets/product-page.js', '8db572284fa66f230b221d1cbb6459a9eaee8380ca15cd5cecac12e9e0b6c59b'],
  [retail, '/consumer-preview/assets/product-paths.js', 'b7c5a4acbcfd36fd5ddaba6c8d6906057e4be6be7c96f4d565c1d1a7c80ee7d0'],
  [retail, '/consumer-preview/assets/shop.css', '2ce3ae12fcd4b6bf1e7cd532370f5c5fb40500fb2ece6a3925b58005dad03706'],
  [retail, '/consumer-preview/assets/style.css', '96f0e235cfbe17df20d589e98c6d729e6ba1f2559ed018de5a83f062428cb390'],
  [rota, '/rota/leave.css', '41e5e6dfe9472e0c3efc036bccc1e9952631bf29d047debd483d2e5738aa92b1'],
  [rota, '/rota/leave.js', '5473407e1e4f2badec28b835160ff7a2cd0d3b6cc094807f443f42b84b91f61d'],
  [rota, '/rota/planner.js', '5dff78eac127f4e5a3c0ef93cea53a8f7645a59b7aa4007f7ebbc9edf64a68a3'],
  [rota, '/rota/rota.css', '6132c7571119415e08d16292b3643c3f80e69d38b57986afd209246e6079755a'],
  [rota, '/rota/rota.js', 'b6f247ac588693589436db475e93a65a6e72bd10ba5d3c5426abf78a3e338ac1'],
  [rota, '/rota/sickness.js', '0bf65abdbf72091de2933871b978604f5b929058ec1754f8948c2adc38ed95b2'],
  [staff, '/app.css', '98feaf8993fc6fcfd9b1c0028ca3c0135865db97e0fa6fca9ca4dfe6e1741778'],
  [staff, '/claude-shim.js', 'c29d3e28a882d39081f3f0cfa43cc930eeff70f7aff5b315a348fcbd1452ad50'],
  [staff, '/diary/allergens.js', '151013fb83cec8dca1276911445d32702872c09f37a57027867313863adbe6a1'],
  [staff, '/diary/core.js', 'f67f958a17f1aed44dafa5ea0e97fd256c86bff4532f00e760c913e0fbf4abb3'],
  [staff, '/diary/inspection-editor.js', '25bb1aab420e1cf66ca6dba5cf17569a7dfdc8361543dd47a230dd29a1096ec0'],
  [staff, '/diary/logs.js', '23c0a548ffd3b12d100936184cf0d3828faab6d1221c7966c7b4ff742eec4cd4'],
  [staff, '/diary/maintenance-workspace.js', 'edae37b245ced46163d2f5f868d98c4abc995642904a8c78f79e90f33869bc51'],
  [staff, '/diary/management.js', '17466f7212f55762ed2687e3b25cbc01984cf74cc08507e0105c2b4e28b63863'],
  [staff, '/diary/plan-editor.js', '8d9b6995bdfa5361a399f11fc769493699509a5163d1db224faad4452ac34c89'],
  [staff, '/diary/records.js', '58fef7699d9b6049b5b96c031c93b926b171603378afbcd2f21aa8d1b84aff94'],
  [staff, '/diary/reports.js', '9548d8c9ead94d5484f6e6ed5327a312c2816192af850f3d236f8ee853aa0f7e'],
  [staff, '/diary/shell.js', '31f16fbcdfa17f22c1f94c3cc79cb3a9ef61688b29fd4bc8a2ba3cf4a8d0c56c'],
  [staff, '/diary/start.js', 'e9295075a8716fea9c621a024a6a74c21f959fd82c6ba862a6790da32c92f175'],
  [staff, '/diary/today.js', '6746c9b721da1bba72d05067651cd0c592198417692511a81dc9d08107d52efe'],
  [staff, '/diary/week.js', 'c89bef026ada16034b835d54fc21e564d617afb8768e319748db71fb1b2a9f2b'],
  [staff, '/diary/workspace-refinements.css', 'cb974ef89c52c77074714c594632fbb37e8434b2abf8cf3a0201975b5d70d2e9'],
  [staff, '/errors.js', 'c67accb420de7e2dcc80fd2ece0ea699973da0aaf32b524760aaf5b8040f31e8'],
  [staff, '/orders/orders.css', 'de5b6ba5f843a40715770e336ea473a9f747c5fd7ae17cc7f13eab90978e734e'],
  [staff, '/orders/orders.js', 'dba31da30997fc6a7bbb18bd7328c8883a4ccc317b5b4e39ed90339bb0aab9db'],
  [staff, '/pinpad.js', '871ffd2d7de7f34dbf6b07739facecf450c6190dc271e64acb63f6f66b30850c'],
  [staff, '/shared/collection-handover.css', '19bfd9068f1ec4bf4aeb5c573053b667ab317d45d45dcdc5689541d2815e1d5e'],
  [staff, '/shared/collection-handover.js', 'd8cbf0b7e6337662cbd236f004a5218d8f5904e4fb1c8cedbb408b47d8287a44'],
  [staff, '/shared/core.js', '9546d5babe517d06c064a389acb129f58461be3fcfac21d9fedc468c0aeae392'],
  [staff, '/shared/dispatch-queue.css', '886372a7f0639ae5fda58a99a125381edd7c57c42e97309fe90cda395634abdd'],
  [staff, '/shared/dispatch-queue.js', 'b8f2d0ccabc75f5cbafaa7f19b59e451f46b84c9c50d3304bc82cc56678436d4'],
  [staff, '/shared/wholesale-boxes.js', 'b2ff46ae95410c44e151bdb4358c651328c29d8d4dcc0eb2b3b3f8357afd73a7'],
  [staff, '/shared/wholesale-packing.css', '19258ca57c35d71792d9e13d511f1f38cbf1c90a0ed877478f69a77984c51083'],
  [staff, '/shared/wholesale-packing.js', '84f8a827951e3be3c6211cc734412d333d07f13682b2d5655bb5be440c659177'],
  [staff, '/shared/workspace-theme.css', '00e74e609318b9212e8ba5cb79f132e328c2be42930acde417bc405534dd593c'],
  [staff, '/signin.js', '32386fe5ce7224a44249d7c46d478e3a7908f422d20930bd29c394d61db689a7'],
  [staff, '/theme.css', '0826576bf902690fa30da288fee507c4e468ec2005491797889934b74647dcdf'],
  [staff, '/ui.css', '4bee11cf2722e2de768e5548bc59751101a7e66b48feffa7485e4423125ec4c9'],
  [wholesale, '/wholesale/catalogue-ui.js', 'ed5024e5311748055b25cdec3902ec515b5623c114d9633ea802cac5a9681c6d'],
  [wholesale, '/wholesale/catalogue.css', 'd9450579fa19fff366f9dc9520615bdf6f161302a4d0820f34a35ad3565991ad'],
  [wholesale, '/wholesale/signin.js', '2d8723af074f406b19d63cc91167716c4126290d814854fe516ac8ac04e672be'],
  [wholesale, '/wholesale/wholesale.css', '0711e0a8b0427660390fa06051fe23e869b2c8416f94011552caf13bed28f47e'],
  [wholesale, '/wholesale/wholesale.js', '60838c812b7c2b7c95ad1a5e4c5754e987f7602a341488b6168d75cf57a7a77e'],
];
for (const [origin, path, rawHash, versionedHash = rawHash] of assets) {
  for (const prefix of ['', graph]) {
    const response = await get(origin + prefix + path);
    assert.equal(response.status, 200, origin + prefix + path);
    assert.match(response.headers.get('content-type') || '', path.endsWith('.css') ? /text\/css/ : /javascript/, path);
    assert.equal(createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex'), prefix ? versionedHash : rawHash, origin + prefix + path);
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
