import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const current = 'e351233b6662b6b80fc0';
const retained = '379e35c9ab74d6a982cb';
const entry = '/wholesale/wholesale.js';
const trade = 'https://strangerscoffee.trade';
const version = (graph, path) => `/_releases/${graph}${path}`;
const currentDigest = '71ee235782524bcfc6350d8ee66d257bb8fb594069450dd2ebf505d6072799e6';
const currentAssets = [
  { path: entry, digest: currentDigest, cache: /must-revalidate/ },
  { path: version(current, entry), digest: currentDigest, cache: /immutable/ },
];
const retainedAsset = { path: version(retained, entry), digest: '212671915ca67feb81164ca08e552ee98b47d93ea3a9018b33b6424dd12f3a62', cache: /immutable/ };

function verifyBytes(path, bytes, digest) {
  assert.equal(createHash('sha256').update(bytes).digest('hex'), digest, `Asset digest for ${path}`);
}

async function verifyAssetPackage(assetRoot, revision) {
  const manifest = JSON.parse(await readFile(join(assetRoot, '_releases/manifest.json'), 'utf8'));
  assert.equal(manifest.source, revision, 'Built asset manifest revision');
  assert.equal(manifest.current, current, 'Built browser asset graph');
  assert.equal(manifest.previous, current, 'The base and current browser asset graphs match');
  assert.deepEqual(manifest.retained, [current], 'The identical base graph appears once in the two-archive fixture');
  assert.equal(manifest.byContent[entry] ?? manifest.current, current, 'Current Wholesale buyer module graph');
  assert.ok(manifest.files.includes(entry), 'Built Wholesale buyer module');
  await Promise.all(currentAssets.map(async ({ path, digest }) => {
    verifyBytes(path, await readFile(join(assetRoot, path.slice(1))), digest);
  }));
  console.log('Verified the package revision and deduplicated unchanged browser graph.');
}

async function verifyFixture(appRoot, revision) {
  const load = path => import(pathToFileURL(resolve(appRoot, path)).href);
  const [{ startEditorFixture }, { verifyPublicRoutes }] = await Promise.all([
    load('test/editor-integration-fixture.mjs'), load('scripts/production-smoke.mjs'),
  ]);
  const fixture = await startEditorFixture({ bindings: { ROTA_HOST: { type: 'text', value: 'rota.staffstrangerscoffee.com' } } });
  try {
    const request = (url, init) => {
      assert.equal(init.method ?? 'GET', 'GET', url.href);
      assert.equal(init.redirect, 'manual', url.href);
      return fixture.runtime.dispatchFetch(url.href, init);
    };
    await verifyPublicRoutes(revision, request);
    await verifyPublicAssets(revision, request, currentAssets);
  } finally {
    await fixture.stop();
  }
  console.log('Verified the public route and asset checks against the locally built Worker.');
}

async function verifyPublicAssets(revision, request, checkedAssets) {
  async function get(path, verify) {
    const url = new URL(path, trade);
    const response = await request(url, {
      method: 'GET', redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(15000),
    });
    try {
      assert.equal(response.status, 200, url.href);
      await verify(response, url);
    } finally {
      if (!response.bodyUsed) await response.body?.cancel();
    }
  }

  await get('/signin', async (response, url) => {
    assert.match(response.headers.get('content-type') ?? '', /text\/html/, url.href);
    assert.match(response.headers.get('cache-control') ?? '', /no-store/, url.href);
    const html = await response.text();
    assert.ok(html.includes(`<meta name="sc-release" content="${revision}">`), 'Release marker on ' + url.href);
    assert.ok(html.includes(`<script src="${version(current, '/wholesale/signin.js')}" defer>`), 'Unchanged sign-in script URL on ' + url.href);
  });
  await Promise.all(checkedAssets.map(({ path, digest, cache }) => get(path, async (response, url) => {
    assert.match(response.headers.get('content-type') ?? '', /javascript/, url.href);
    assert.match(response.headers.get('cache-control') ?? '', cache, url.href);
    verifyBytes(path, Buffer.from(await response.arrayBuffer()), digest);
  })));
}

export async function verifyLiveRelease(revision, request = fetch) {
  await verifyPublicAssets(revision, request, [...currentAssets, retainedAsset]);
  console.log('Verified the release marker, unchanged current browser assets, and retained browser assets for ' + revision);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [mode, root, sha] = process.argv.slice(2);
  const revision = sha ?? mode;
  assert.match(revision ?? '', /^[a-f0-9]{40}$/, 'Pass the exact application SHA.');
  if (mode === '--package') {
    await verifyAssetPackage(root, revision);
  } else if (mode === '--fixture') {
    await verifyFixture(root, revision);
  } else {
    await verifyLiveRelease(revision);
  }
}
