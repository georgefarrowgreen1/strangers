import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const admin = 'https://admin.staffstrangerscoffee.com';
const consumer = 'https://preview.staffstrangerscoffee.com';
const assets = [
  [
    "/_releases/20dc34a8541802a70fbb/admin/admin.js",
    "c1274573d419195749bee2a8ee6cac2b2bf91047e4e9a73448e99878325d4d3d"
  ],
  [
    "/_releases/20dc34a8541802a70fbb/admin/crm.js",
    "565850da39b5ca7a8cce681fdba5810155319821e063b44f16ebaf721af03630"
  ],
  [
    "/_releases/20dc34a8541802a70fbb/admin/crm-account.js",
    "61f51c36e0b8aebe5083e60134e8062e938bc76294443dc12b2487667b2d46a0"
  ],
  [
    "/_releases/20dc34a8541802a70fbb/admin/crm-account-directory.js",
    "45e02c8d7a4a68c5e8feb8e87d0a3f19f8a8ee8ff560e6a79df5391d0860c287"
  ],
  [
    "/_releases/20dc34a8541802a70fbb/admin/crm-account-billing.js",
    "874b81ae795f789e13cc4f37a8c532242a06d9764a4692896818713c1a3e1d61"
  ],
  [
    "/_releases/20dc34a8541802a70fbb/admin/crm-account-coffee.js",
    "eeb1b9e35d3ec8250f6cba204d59219a8d53eca81efbf3732132a0de65b9832b"
  ],
  [
    "/_releases/20dc34a8541802a70fbb/admin/crm-account-shipping.js",
    "78c0008af53e513b85f1c29f0b60f93b1fbaf693dbc30bb5d14db22efc40eede"
  ],
  [
    "/_releases/20dc34a8541802a70fbb/admin/crm-account-support.js",
    "3ea426b715c061220de1e3282c5d5e3da4a697509fdbdc630d786c1d001614f1"
  ],
  [
    "/_releases/e13e80e6be5ed8752ea3/admin/crm-account-consolidation.css",
    "040dac655e87ac11121a280a0a30067263ccf57d07a5094119d362a0cb8b5f46"
  ],
  [
    "/_releases/20dc34a8541802a70fbb/admin/wholesale.js",
    "32a3128aeaa12083527e48c9e5b0b873e9e2d381b73e5f40184507ff8c8e5382"
  ],
  [
    "/_releases/20dc34a8541802a70fbb/admin/wholesale-invoice-workspace.js",
    "67a91f9ee93be4b172cf342c2b42aa9c6fe7e4fcfe875acbe24243c39286b473"
  ],
  [
    "/_releases/20dc34a8541802a70fbb/admin/consumer.js",
    "53e77b48cc73411a0c91c76e28600b1c644c26d15bcf69e1217d51a204ed600b"
  ]
];
for (const [path, expected] of assets) {
  const response = await fetch(admin + path, {redirect:'manual',signal:AbortSignal.timeout(15000)});
  assert.equal(response.status, 200, path);
  assert.match(response.headers.get('content-type') || '', path.endsWith('.js') ? /javascript/ : /text\/css/);
  assert.equal(createHash('sha256').update(new Uint8Array(await response.arrayBuffer())).digest('hex'), expected, path);
}
for (const [origin, expected] of [[admin,401],[consumer,404]]) {
  for (const path of ['/api/admin/crm/features','/api/admin/crm/customers/wholesale%3Arelease-check/account','/api/admin/consumer/contacts?q=example','/api/admin/crm/support/statuses?ids=%5B%5D']) {
    const response = await fetch(origin + path, {redirect:'manual',signal:AbortSignal.timeout(15000)});
    assert.equal(response.status, expected, origin + path);
    await response.body?.cancel();
  }
}
const contactScript = await fetch(consumer + '/consumer-preview/assets/contact.js',{redirect:'manual',signal:AbortSignal.timeout(15000)});
assert.equal(contactScript.status,200,'Public storefront contact form');
assert.equal(createHash('sha256').update(new Uint8Array(await contactScript.arrayBuffer())).digest('hex'), '29e7ffd09eb5272cd5cb5fb14c4945df129d96172e9b1a7eb5e2fec1f20eabf4');
console.log('Verified the production Customers assets, the storefront form and unauthenticated access boundaries.');
