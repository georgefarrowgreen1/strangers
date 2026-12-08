import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const retail = 'https://preview.staffstrangerscoffee.com';
const graph = 'f636a777fdef69fd18cb';
const prefix = '/consumer-preview/assets/';
const checkoutPage = '/checkout/';
const entry = prefix + 'app.js';
const recovery = prefix + 'checkout-page.js';
const stylesheet = prefix + 'checkout.css';
const immutable = path => `/_releases/${graph}${path}`;
const reviewedAssets = [
  { path: entry, raw: '788c4f8c9bf67c81253abc03d1984d26c809b9f8f3a364a68637374b62190505', pinned: '788c4f8c9bf67c81253abc03d1984d26c809b9f8f3a364a68637374b62190505', type: /javascript/ },
  { path: recovery, raw: 'c4735ea2009f3e839208586374b165f06c8b123e483909f3fbd63a8d4310c8b0', pinned: 'c4735ea2009f3e839208586374b165f06c8b123e483909f3fbd63a8d4310c8b0', type: /javascript/ },
  { path: stylesheet, raw: '1eade89b1a9fc6698d795a0637f49feff889eaa6e299bd4d7436546b80f7be56', pinned: '1eade89b1a9fc6698d795a0637f49feff889eaa6e299bd4d7436546b80f7be56', type: /text\/css/ },
];
const assets = reviewedAssets.flatMap(({ path, raw, pinned, type }) => [
  { path, digest: raw, type },
  { path: immutable(path), digest: pinned, type },
]);

function verifyPins(revision) {
  assert.match(revision ?? '', /^[a-f0-9]{40}$/, 'Pass the application SHA.');
  assert.match(graph, /^[a-f0-9]{20}$/, 'Use the reviewed checkout asset graph.');
  for (const { path, digest } of assets) assert.match(digest, /^[a-f0-9]{64}$/, `Reviewed digest for ${path}`);
}

function verifyAsset(path, bytes, digest) {
  assert.equal(createHash('sha256').update(bytes).digest('hex'), digest, `Asset digest for ${path}`);
  if (path === entry || path === immutable(entry)) {
    assert.match(bytes.toString(), /\bimport\(\s*['"]\.\/checkout-page\.js['"]\s*\)/, `Checkout module import in ${path}`);
  }
}

function verifyCheckoutHtml(html, url, assetPath) {
  assert.match(html, /<h1\b[^>]*>Checkout<\/h1>/, url);
  assert.ok(html.includes(`src="${assetPath(entry)}"`), `Checkout entry script on ${url}`);
  assert.ok(html.includes(`href="${assetPath(stylesheet)}"`), `Checkout stylesheet on ${url}`);
}

async function verifyAssetPackage(assetRoot, revision) {
  verifyPins(revision);
  const manifest = JSON.parse(await readFile(join(assetRoot, '_releases/manifest.json'), 'utf8'));
  assert.equal(manifest.source, revision, 'Built asset manifest revision');
  assert.equal(manifest.current, graph, 'Built checkout module graph');
  for (const { path } of reviewedAssets) {
    assert.ok(manifest.files.includes(path), `Missing built asset ${path}`);
    assert.equal(manifest.byContent[path] ?? manifest.current, graph, `Built graph for ${path}`);
  }
  const html = await readFile(join(assetRoot, 'consumer-preview/checkout/index.html'), 'utf8');
  verifyCheckoutHtml(html, checkoutPage, path => path);
  await Promise.all(assets.map(async ({ path, digest }) => {
    verifyAsset(path, await readFile(join(assetRoot, path.slice(1))), digest);
  }));
  console.log('Verified the reviewed checkout page and assets in the built package for ' + revision);
}

export async function verifyLiveRelease(revision, request = fetch) {
  verifyPins(revision);
  const marker = `<meta name="sc-release" content="${revision}">`;

  async function check(path, status, { type, cache, allow = null, body }) {
    const url = new URL(path, retail);
    const response = await request(url, {
      method: 'GET', redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(15000),
    });
    try {
      assert.equal(response.status, status, url.href);
      assert.match(response.headers.get('content-type') ?? '', type, url.href);
      assert.match(response.headers.get('cache-control') ?? '', cache, url.href);
      assert.match(response.headers.get('x-robots-tag') ?? '', /noindex/, url.href);
      assert.equal(response.headers.get('allow'), allow, url.href);
      assert.equal(response.headers.get('set-cookie'), null, url.href);
      await body(response, url.href);
    } finally {
      if (!response.bodyUsed) await response.body?.cancel();
    }
  }

  function page(path) {
    return check(path, 200, {
      type: /text\/html/, cache: /no-store/,
      async body(response, url) {
        assert.equal(response.headers.get('referrer-policy'), 'no-referrer', url);
        const html = await response.text();
        assert.ok(html.includes(marker), 'Release marker on ' + url);
        assert.doesNotMatch(html, /<body[^>]*\bdata-retail-signed-in/, url);
        verifyCheckoutHtml(html, url, immutable);
      },
    });
  }

  function boundary(path, status, error, allow) {
    return check(path, status, {
      type: /application\/json/, cache: /no-store/, allow,
      async body(response, url) {
        assert.equal((await response.json()).error, error, url);
      },
    });
  }

  for (let attempt = 0; ; attempt++) {
    try {
      await Promise.all([
        page(checkoutPage),
        page(checkoutPage + '?fulfilment=collection'),
        ...assets.map(({ path, digest, type }) => check(path, 200, {
          type, cache: path.startsWith('/_releases/') ? /immutable/ : /must-revalidate/,
          async body(response) {
            verifyAsset(path, Buffer.from(await response.arrayBuffer()), digest);
          },
        })),
      ]);
      break;
    } catch (error) {
      if (attempt >= 5) throw error;
      await pause(5000);
    }
  }

  await Promise.all([
    boundary('/api/account', 401, 'sign_in_required'),
    boundary('/api/retail/orders', 405, 'method_not_allowed', 'POST'),
  ]);
  console.log('Verified the live checkout page, raw and immutable recovery assets, and signed-out boundaries for ' + revision);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === '--package') {
    await verifyAssetPackage(process.argv[3], process.argv[4]);
  } else {
    await verifyLiveRelease(process.argv[2]);
  }
}
