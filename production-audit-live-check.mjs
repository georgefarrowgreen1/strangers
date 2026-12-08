import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';

const revision = process.argv[2];
assert.match(revision ?? '', /^[a-f0-9]{40}$/, 'Pass the merged application SHA.');
const origin = 'https://preview.staffstrangerscoffee.com';
const assets = '/consumer-preview/assets/';
const immutable = '/_releases/38d0a87b75dbb5edaea5' + assets;
const marker = '<meta name="sc-release" content="' + revision + '">';
const entry = immutable + 'app.js';
const stylesheet = immutable + 'order-confirmation.css';
const expectedDigests = [
  [assets + 'checkout-page.js', 'b58d19bbd4f3cbe5eaf12547be850524346f350912e47f8cc7c12a3601492632'],
  [immutable + 'checkout-page.js', 'b58d19bbd4f3cbe5eaf12547be850524346f350912e47f8cc7c12a3601492632'],
  [assets + 'order-confirmation.css', '7fd7568a9c5cf7f66a216557f90685f2b26825fbce36ab87a7a8378a956f0d8d'],
  [stylesheet, '7fd7568a9c5cf7f66a216557f90685f2b26825fbce36ab87a7a8378a956f0d8d'],
];
const reference = 'SC-00000000';
const checkout = ['/checkout/', '/checkout/?order=' + reference];
const get = path => fetch(new URL(path, origin), {
  method: 'GET', redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(15000),
});

async function checkPage(path) {
  const response = await get(path);
  try {
    if (response.status === 503) return false;
    assert.equal(response.status, 200, path);
    assert.match(response.headers.get('content-type') ?? '', /text\/html/, path);
    assert.match(response.headers.get('x-robots-tag') ?? '', /noindex/, path);
    assert.match(response.headers.get('cache-control') ?? '', /no-store/, path);
    assert.equal(response.headers.get('set-cookie'), null, path);
    const html = await response.text();
    if (!html.includes(marker)) return false;
    assert.ok(html.includes(`src="${entry}"`), path + ' should load the reviewed checkout module graph.');
    assert.ok(html.includes(`href="${stylesheet}"`), path + ' should load the reviewed order status stylesheet.');
    assert.doesNotMatch(html, /<body[^>]*\bdata-retail-signed-in/, path);
    return true;
  } finally {
    if (!response.bodyUsed) await response.body?.cancel();
  }
}

async function checkEntry() {
  const response = await get(entry);
  try {
    if (response.status === 404 || response.status === 503) return false;
    assert.equal(response.status, 200, entry);
    assert.match(response.headers.get('content-type') ?? '', /javascript/, entry);
    assert.match(response.headers.get('cache-control') ?? '', /immutable/, entry);
    assert.match(await response.text(), /\bimport\(\s*['"]\.\/checkout-page\.js['"]\s*\)/, entry);
    return true;
  } finally {
    if (!response.bodyUsed) await response.body?.cancel();
  }
}

async function checkAsset([path, expected]) {
  const response = await get(path);
  try {
    if (response.status === 404 || response.status === 503) return false;
    assert.equal(response.status, 200, path);
    assert.match(response.headers.get('content-type') ?? '', path.endsWith('.css') ? /text\/css/ : /javascript/, path);
    assert.match(response.headers.get('cache-control') ?? '', path.startsWith('/_releases/') ? /immutable/ : /must-revalidate/, path);
    return createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex') === expected;
  } finally {
    if (!response.bodyUsed) await response.body?.cancel();
  }
}

async function checkBoundary(path, status, headers) {
  const response = await get(path);
  try {
    assert.equal(response.status, status, path);
    for (const [header, expected] of Object.entries(headers)) assert.equal(response.headers.get(header), expected, path);
    assert.equal(response.headers.get('set-cookie'), null, path);
  } finally {
    await response.body?.cancel();
  }
}

let verified = false;
for (let attempt = 0; attempt < 6; attempt++) {
  if ((await Promise.all(checkout.map(checkPage))).every(Boolean) && await checkEntry()
      && (await Promise.all(expectedDigests.map(checkAsset))).every(Boolean)) {
    verified = true;
    break;
  }
  if (attempt < 5) await pause(5000);
}
assert.ok(verified, 'The checkout release and reviewed raw and immutable assets did not propagate within the release check window.');
const signedOut = {'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store'};
const postOnly = {...signedOut, allow: 'POST'};
await Promise.all([
  checkBoundary('/api/account', 401, signedOut),
  checkBoundary('/account/receipts/' + reference + '/', 401, {'cache-control': 'private, no-store'}),
  checkBoundary('/api/retail/orders/' + reference, 405, postOnly),
  checkBoundary('/api/retail/orders/' + reference + '/pdf', 405, postOnly),
]);
console.log('Verified the checkout release marker and module graph, raw and immutable order status assets, and signed-out order routes for ' + revision);
