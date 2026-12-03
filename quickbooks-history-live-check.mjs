import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const admin='https://admin.staffstrangerscoffee.com';
const fetchPublic=url=>fetch(url,{redirect:'manual',signal:AbortSignal.timeout(15000)});
const assets=[
  [
    "/_releases/db2312fe816d13498fc4/admin/quickbooks.js",
    "e19f036f33da65d9f02d42545bb882e4db65f183b8875f17ffc7a3752e31db36"
  ],
  [
    "/_releases/db2312fe816d13498fc4/admin/quickbooks-history.js",
    "75864fc94b865d8865bb400be2c3aff09eb05a7e153fd9e789c836949f361875"
  ],
  [
    "/_releases/406302b3061cb1edfe6a/admin/quickbooks-history.css",
    "0655ad1b102bbae26c946225abe242ba99cde68d92984b085b243b992483ac59"
  ],
  [
    "/_releases/db2312fe816d13498fc4/admin/wholesale-insights.js",
    "370fadb2af810fecac3bc1bec1796d3737eb35f08254cb88036ca28ec86d120e"
  ],
  [
    "/_releases/e37fcb5969e48f06d1cc/admin/wholesale-insights.css",
    "a845101a0dd74f8229dff2b7f764c43d8d433f3a7fb9e564afb72150ca0464f8"
  ],
  [
    "/_releases/db2312fe816d13498fc4/admin/crm-account-billing.js",
    "1831a035c164d3b4c8e5cbae841e7632b521b343657d6b2153bb91915e6c84bc"
  ],
  [
    "/_releases/bc6d3930dbaa4af7587d/admin/crm-account-consolidation.css",
    "4056ab2d3cf48fea0d61c9b99e3eafd158a83e8377d85c15db7749b902292866"
  ]
];
for(const [path,expected] of assets) {
  const response=await fetchPublic(admin+path);
  assert.equal(response.status,200,path);
  assert.equal(createHash('sha256').update(new Uint8Array(await response.arrayBuffer())).digest('hex'), expected,path);
}
const paths=[
  '/api/admin/wholesale/quickbooks/history?environment=production',
  '/api/admin/wholesale/quickbooks/history/matches?environment=production',
  '/api/admin/wholesale/insights/accounting',
  '/api/admin/crm/customers/wholesale%3Arelease-check/account/ledger/history?branch=all'
];
for (const path of paths) {
  for(const [origin,status] of [[admin,401],['https://preview.staffstrangerscoffee.com',404]]) {
    const response=await fetchPublic(origin+path);
    assert.equal(response.status,status,origin+path);
  }
}
console.log('Verified seven production QuickBooks reporting assets and the access boundaries of four Admin endpoints.');
