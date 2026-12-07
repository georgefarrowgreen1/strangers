import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';

const revision = process.argv[2];
assert.match(revision ?? '', /^[a-f0-9]{40}$/, 'Pass the merged application SHA.');

const trade = 'https://strangerscoffee.trade';
const retail = 'https://preview.staffstrangerscoffee.com';
const assets = [
  {
    "path": "/wholesale/wholesale.js",
    "versioned": "/_releases/5efe04b530edd344cefc/wholesale/wholesale.js",
    "rawHash": "5d2ba9b0f65c07aa453fc8fe1466e0e8ab47daccfec69e3871e223d2bf20d10b",
    "versionedHash": "5d2ba9b0f65c07aa453fc8fe1466e0e8ab47daccfec69e3871e223d2bf20d10b"
  }
];
assert.ok(assets.length > 0, 'Pin the changed Trade browser assets from the reviewed build.');

const get = (host, path) => fetch(new URL(path, host), {
  method: 'GET', redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(15000),
});

async function checkRelease() {
  const signIn = await get(trade, '/signin');
  assert.equal(signIn.status, 200);
  assert.match(signIn.headers.get('content-type') ?? '', /text\/html/);
  assert.match(signIn.headers.get('cache-control') ?? '', /no-store/);
  const html = await signIn.text();
  if (!html.includes('<meta name="sc-release" content="' + revision + '">')) return false;
  assert.match(html, /"\/_releases\/[0-9a-f]{20}\/wholesale\/signin\.js"/);

  for (const { path, versioned, rawHash, versionedHash } of assets) {
    const contentType = path.endsWith('.css') ? /text\/css/ : /javascript/;
    for (const [assetPath, hash] of [[path, rawHash], [versioned, versionedHash]]) {
      const response = await get(trade, assetPath);
      if (assetPath === versioned && response.status === 404) {
        await response.body?.cancel();
        return false;
      }
      assert.equal(response.status, 200, assetPath);
      assert.match(response.headers.get('content-type') ?? '', contentType, assetPath);
      if (assetPath === versioned) assert.match(response.headers.get('cache-control') ?? '', /immutable/, assetPath);
      const actual = createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex');
      if (actual !== hash) return false;
    }
  }
  return true;
}

let verified = false;
for (let attempt = 0; attempt < 8; attempt++) {
  verified = await checkRelease();
  if (verified) break;
  if (attempt < 7) await pause(10000);
}
assert.ok(verified, 'The Trade sign-in release marker and buyer assets did not propagate within the release check window.');

const shop = await get(trade, '/');
assert.equal(shop.status, 302);
assert.equal(shop.headers.get('location'), '/signin');
assert.match(shop.headers.get('cache-control') ?? '', /no-store/);
await shop.body?.cancel();

for (const path of ['/api/wholesale/orders', '/api/wholesale/invoices', '/api/wholesale/invoices/1/pdf']) {
  const signedOut = await get(trade, path);
  assert.equal(signedOut.status, 401, path);
  assert.match(signedOut.headers.get('cache-control') ?? '', /no-store/, path);
  assert.equal((await signedOut.json()).code, 'unauthenticated', path);

  const retailResponse = await get(retail, path);
  assert.equal(retailResponse.status, 404, path);
  await retailResponse.body?.cancel();
}

console.log('Verified the Trade history release assets and signed-out access for ' + revision);
