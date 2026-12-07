import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';

const revision = process.argv[2];
assert.match(revision ?? '', /^[a-f0-9]{40}$/, 'Pass the merged application SHA.');
const origin = 'https://preview.staffstrangerscoffee.com';
const graph = '511f15f37f8fd28fa4f9';
const assets = [
  {
    "file": "app.js",
    "raw": "788c4f8c9bf67c81253abc03d1984d26c809b9f8f3a364a68637374b62190505",
    "versioned": "788c4f8c9bf67c81253abc03d1984d26c809b9f8f3a364a68637374b62190505"
  }
];
const marker = '<meta name="sc-release" content="' + revision + '">';
const paths = ['/coffee/', '/coffee/p/roasters-tasting-flight/'];
assert.match(graph, /^[a-f0-9]{20}$/);
assert.ok(Array.isArray(assets) && assets.length > 0, 'Pin the changed browser assets from the reviewed build.');

const get = path => fetch(new URL(path, origin), {
  method: 'GET', redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(15000),
});

async function checkPage(path) {
  const response = await get(path);
  if (response.status === 503) {
    await response.body?.cancel();
    return false;
  }
  assert.equal(response.status, 200, path);
  assert.match(response.headers.get('content-type') ?? '', /text\/html/, path);
  assert.match(response.headers.get('x-robots-tag') ?? '', /noindex/, path);
  const html = await response.text();
  if (!html.includes(marker)) return false;
  assert.ok(html.includes('/_releases/' + graph + '/consumer-preview/assets/app.js'), path + ' must load the reviewed storefront module graph.');
  return true;
}

async function checkAsset({ file, raw, versioned }) {
  const asset = '/consumer-preview/assets/' + file;
  const mime = file.endsWith('.css') ? /text\/css/ : /javascript/;
  for (const [path, expected] of [[asset, raw], ['/_releases/' + graph + asset, versioned]]) {
    const response = await get(path);
    if (response.status === 404) {
      await response.body?.cancel();
      return false;
    }
    assert.equal(response.status, 200, path);
    assert.match(response.headers.get('content-type') ?? '', mime, path);
    const hash = createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex');
    if (hash !== expected) return false;
  }
  return true;
}

let verified = false;
for (let attempt = 0; attempt < 6; attempt++) {
  const pages = await Promise.all(paths.map(checkPage));
  if (pages.every(Boolean) && (await Promise.all(assets.map(checkAsset))).every(Boolean)) {
    verified = true;
    break;
  }
  if (attempt < 5) await pause(5000);
}
assert.ok(verified, 'The consumer pages and reviewed raw and versioned assets did not propagate within the release check window.');
console.log('Verified the coffee catalogue, Tasting Flight and changed assets for ' + revision);
