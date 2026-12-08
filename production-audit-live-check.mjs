import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const admin = 'https://admin.staffstrangerscoffee.com';
const staff = 'https://staffstrangerscoffee.com';
const rota = 'https://rota.staffstrangerscoffee.com';
const retail = 'https://preview.staffstrangerscoffee.com';
const trade = 'https://strangerscoffee.trade';
const absenceReview = '/api/rota/leave/requests/1';
const graph = 'e6bbd5db8183496ef39e';
const previousGraph = '546e3488fa0b19a8b83c';
const rotaScript = {
  path: '/rota/rota.js', release: graph, digest: '5988ea2c80bbdf08147f6b58f257e380395c3b959c69d229103235a199929e95', type: /javascript/,
};
const leaveScript = {
  path: '/rota/leave.js', release: graph, digest: '6019d5fe9c4b6a02c384066fd004324242e5223ebe82be5e0a250a27b3dcad5d', type: /javascript/,
};
const leaveStylesheet = {
  path: '/rota/leave.css', release: 'e23a163eac5ded3f7150', digest: '41e5e6dfe9472e0c3efc036bccc1e9952631bf29d047debd483d2e5738aa92b1', type: /text\/css/,
};
const assets = [rotaScript, leaveScript, leaveStylesheet];
const retainedAssets = [
  { ...rotaScript, release: previousGraph, digest: 'b6f247ac588693589436db475e93a65a6e72bd10ba5d3c5426abf78a3e338ac1' },
  { ...leaveScript, release: previousGraph, digest: '74a9e06cd570074ff295f4f444f1e697a8bd03f86d238e1f2cf2abf37adc6a8e' },
];
const immutable = ({ path, release }) => `/_releases/${release}${path}`;

function verifyPins(revision) {
  assert.match(revision ?? '', /^[a-f0-9]{40}$/, 'Use the reviewed application revision');
  assert.match(graph, /^[a-f0-9]{20}$/, 'Use the reviewed Rota asset graph');
  for (const { path, release, digest } of [...assets, ...retainedAssets]) {
    assert.match(release, /^[a-f0-9]{20}$/, 'Reviewed asset release for ' + path);
    assert.match(digest, /^[a-f0-9]{64}$/, 'Reviewed asset digest for ' + path);
  }
}

function verifyBytes(path, bytes, asset) {
  assert.equal(createHash('sha256').update(bytes).digest('hex'), asset.digest, 'Asset digest at ' + path);
}

function verifyRevision(html, revision, page) {
  assert.ok(html.includes(`<meta name="sc-release" content="${revision}">`), 'Release marker on ' + page);
}

function verifyRotaRegistration(html, pathFor) {
  assert.ok(html.includes(`<script src="${pathFor(rotaScript)}"></script>`), 'Rota entry script serves the reviewed asset');
  const leave = html.match(/<template\b[^>]*\bid="rota-leave-assets"[^>]*>([\s\S]*?)<\/template>/)?.[1];
  assert.ok(leave, 'Leave registered in the deferred Rota loader');
  const scripts = [...leave.matchAll(/<script\b[^>]*\btype="module"[^>]*\bsrc="([^"]+)"/g)]
    .map(([, src]) => src);
  assert.deepEqual(scripts, [pathFor(leaveScript)], 'Rota leave script registered in the deferred module graph');
  const styles = [...leave.matchAll(/<link\b[^>]*\brel="stylesheet"[^>]*\bhref="([^"]+)"/g)]
    .map(([, href]) => href);
  assert.deepEqual(styles, [pathFor(leaveStylesheet)], 'Rota leave stylesheet registered in the deferred loader');
}

async function verifyAssetPackage(assetRoot, revision) {
  verifyPins(revision);
  const manifest = JSON.parse(await readFile(join(assetRoot, '_releases/manifest.json'), 'utf8'));
  assert.equal(manifest.source, revision, 'Built asset manifest revision');
  assert.equal(manifest.current, graph, 'Built Rota asset graph');
  assert.equal(manifest.previous, previousGraph, 'Previous Rota asset graph');
  assert.ok(manifest.retained.includes(previousGraph), 'Previous Rota graph is retained');
  verifyRotaRegistration(await readFile(join(assetRoot, 'rota/index.html'), 'utf8'), ({ path }) => path);
  for (const asset of assets) {
    assert.ok(manifest.files.includes(asset.path), asset.path);
    assert.equal(manifest.byContent[asset.path] ?? manifest.current, asset.release, 'Manifest release for ' + asset.path);
    for (const path of [asset.path, immutable(asset)]) {
      verifyBytes(path, await readFile(join(assetRoot, path.slice(1))), asset);
    }
  }
  for (const asset of retainedAssets) {
    const path = immutable(asset);
    verifyBytes(path, await readFile(join(assetRoot, path.slice(1))), asset);
  }
  console.log('Verified the reviewed and retained Rota assets and loader registrations in the built package.');
}

function makeGet(request) {
  return async (origin, path, { status, type, cache, location, cookie, read } = {}) => {
    const url = new URL(path, origin);
    const response = await request(url, {
      method: 'GET', redirect: 'manual', cache: 'no-store',
      headers: cookie ? { cookie } : undefined, signal: AbortSignal.timeout(15000),
    });
    try {
      assert.equal(response.status, status, url.href);
      if (type) assert.match(response.headers.get('content-type') ?? '', type, url.href);
      if (cache) assert.match(response.headers.get('cache-control') ?? '', cache, url.href);
      if (location) {
        assert.ok(response.headers.get('location'), url.href);
        assert.equal(new URL(response.headers.get('location'), url).href, new URL(location, url).href, url.href);
      } else {
        assert.equal(response.headers.get('location'), null, url.href);
      }
      assert.match(response.headers.get('x-robots-tag') ?? '', /noindex/, url.href);
      assert.equal(response.headers.get('access-control-allow-origin'), null, url.href);
      await read?.(response, url.href);
    } finally {
      if (!response.bodyUsed) await response.body?.cancel();
    }
  };
}

function checkAsset(get, origin, asset, path, cache, cookie) {
  return get(origin, path, {
    status: 200, type: asset.type, cache, cookie,
    async read(response, url) {
      verifyBytes(url, Buffer.from(await response.arrayBuffer()), asset);
    },
  });
}

function verifyAssets(get, cookie) {
  return Promise.all([rota, staff].flatMap(origin => [
    ...assets.map(asset => checkAsset(get, origin, asset, asset.path, /must-revalidate/, cookie)),
    ...[...assets, ...retainedAssets].map(asset => checkAsset(get, origin, asset, immutable(asset), /immutable/, cookie)),
  ]));
}

function checkSignedOutApiBoundary(get, origin, path) {
  return get(origin, path, {
    status: 401, type: /application\/json/, cache: /no-store/,
    async read(response, url) {
      const body = await response.json();
      assert.equal(body.code, 'unauthenticated', url);
      assert.deepEqual(Object.keys(body).sort(), ['code', 'message'], url);
    },
  });
}

function verifySignedOutBoundaries(get) {
  return Promise.all([
    get(rota, '/', { status: 302, cache: /no-store/, location: '/signin' }),
    get(staff, '/rota/', { status: 302, cache: /no-store/, location: '/signin?next=%2Frota%2F' }),
    ...[rota, staff, admin].map(origin => checkSignedOutApiBoundary(get, origin, absenceReview)),
    ...[retail, trade].map(origin => get(origin, absenceReview, { status: 404 })),
    ...assets.flatMap(asset => [
      get(retail, asset.path, { status: 404 }),
      get(retail, immutable(asset), { status: 404 }),
      get(admin, asset.path, { status: 302, cache: /no-store/, location: '/signin?next=' + encodeURIComponent(asset.path) }),
      get(admin, immutable(asset), { status: 404 }),
      get(trade, asset.path, { status: 302, cache: /no-store/, location: '/signin' }),
      get(trade, immutable(asset), { status: 404 }),
    ]),
  ]);
}

async function verifyFixture(appRoot, revision) {
  verifyPins(revision);
  const { startEditorFixture } = await import(pathToFileURL(resolve(appRoot, 'test/editor-integration-fixture.mjs')).href);
  const fixture = await startEditorFixture({
    bindings: { ROTA_HOST: { type: 'text', value: new URL(rota).hostname } },
  });
  const get = makeGet((url, init) => fixture.runtime.dispatchFetch(url.href, init));
  try {
    await get(rota, '/', {
      status: 200, type: /text\/html/, cache: /no-store/, cookie: fixture.cookie,
      async read(response, url) {
        const html = await response.text();
        verifyRevision(html, revision, url);
        verifyRotaRegistration(html, immutable);
      },
    });
    await verifyAssets(get, fixture.cookie);
    await verifySignedOutBoundaries(get);
  } finally {
    await fixture.stop();
  }
  console.log('Verified the authenticated local Rota page registers the reviewed immutable assets and the signed-out boundaries hold.');
}

export async function verifyLiveRelease(revision, request = fetch) {
  verifyPins(revision);
  const get = makeGet(request);
  for (let attempt = 0; ; attempt++) {
    try {
      await Promise.all([
        get(staff, '/signin', {
          status: 200, type: /text\/html/, cache: /no-store/,
          async read(response, url) {
            verifyRevision(await response.text(), revision, url);
          },
        }),
        verifyAssets(get),
      ]);
      break;
    } catch (error) {
      if (attempt >= 5) throw error;
      await pause(5000);
    }
  }
  await verifySignedOutBoundaries(get);
  console.log('Verified the public staff sign-in revision, the raw and immutable Rota leave assets, and signed-out page and API boundaries for ' + revision);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === '--package') {
    await verifyAssetPackage(process.argv[3], process.argv[4]);
  } else if (process.argv[2] === '--fixture') {
    await verifyFixture(process.argv[3], process.argv[4]);
  } else {
    await verifyLiveRelease(process.argv[2]);
  }
}
