import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const admin = 'https://admin.staffstrangerscoffee.com';
const staff = 'https://staffstrangerscoffee.com';
const retail = 'https://preview.staffstrangerscoffee.com';
const adminPage = '/';
const segments = '/api/admin/crm/segments';
const graph = 'ed978700053f23f4f715';
const crmScript = {
  path: '/admin/crm.js', release: graph, digest: '7de2f3796dca4b214e9aa883414ff882cbdf46b0ae9f92e953643319865d21ca', type: /javascript/,
};
const crmStylesheet = {
  path: '/admin/crm.css', release: 'f529a4e736daa54e5234', digest: '27e11d48e58282b7e678caa2e8ca5c3887af80aab2d58f0d40cfbe5db8a18668', type: /text\/css/,
};
const assets = [crmScript, crmStylesheet];
const immutable = ({ path, release }) => `/_releases/${release}${path}`;

function verifyPins(revision) {
  assert.match(revision ?? '', /^[a-f0-9]{40}$/, 'Use the reviewed application revision');
  assert.match(graph, /^[a-f0-9]{20}$/, 'Use the reviewed CRM asset graph');
  for (const { path, release, digest } of assets) {
    assert.match(release, /^[a-f0-9]{20}$/, 'Reviewed asset release for ' + path);
    assert.match(digest, /^[a-f0-9]{64}$/, 'Reviewed asset digest for ' + path);
  }
}

function verifyBytes(path, bytes, digest) {
  assert.equal(createHash('sha256').update(bytes).digest('hex'), digest, 'Asset digest at ' + path);
}

function verifyRevision(html, revision, page) {
  assert.ok(html.includes(`<meta name="sc-release" content="${revision}">`), 'Release marker on ' + page);
}

function verifyCrmRegistration(html, pathFor) {
  const tags = [...html.matchAll(/<script\b[^>]*\bdata-sc-module="AdminCrm"[^>]*>/g)].map(([tag]) => tag);
  assert.equal(tags.length, 1, 'One Admin CRM loader registration');
  assert.match(tags[0], /\btype="application\/x-sc-script"/);
  assert.match(tags[0], /\bdata-sc-group="crm"/);
  assert.equal(tags[0].match(/\bsrc="([^"]+)"/)?.[1], pathFor(crmScript), 'CRM script registered in the Admin loader');
  const crmStyles = html.match(/<template\b[^>]*\bdata-sc-group="crm"[^>]*>([\s\S]*?)<\/template>/)?.[1];
  assert.ok(crmStyles, 'CRM stylesheet group registered in the Admin loader');
  const links = [...crmStyles.matchAll(/<link\b[^>]*\brel="stylesheet"[^>]*\bhref="([^"]+)"/g)]
    .map(([, href]) => href).filter(href => href.endsWith(crmStylesheet.path));
  assert.deepEqual(links, [pathFor(crmStylesheet)], 'CRM stylesheet registered in the Admin loader');
}

async function verifyAssetPackage(assetRoot, revision) {
  verifyPins(revision);
  const manifest = JSON.parse(await readFile(join(assetRoot, '_releases/manifest.json'), 'utf8'));
  assert.equal(manifest.source, revision, 'Built asset manifest revision');
  assert.equal(manifest.current, graph, 'Built CRM asset graph');
  verifyCrmRegistration(await readFile(join(assetRoot, 'admin/index.html'), 'utf8'), ({ path }) => path);
  for (const asset of assets) {
    assert.ok(manifest.files.includes(asset.path), asset.path);
    assert.equal(manifest.byContent[asset.path] ?? manifest.current, asset.release, 'Manifest release for ' + asset.path);
    for (const path of [asset.path, immutable(asset)]) {
      verifyBytes(path, await readFile(join(assetRoot, path.slice(1))), asset.digest);
    }
  }
  console.log('Verified the reviewed CRM assets and loader registration in the built asset package.');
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

function checkAsset(get, asset, path, cache, cookie) {
  return get(admin, path, {
    status: 200, type: asset.type, cache, cookie,
    async read(response, url) {
      verifyBytes(url, Buffer.from(await response.arrayBuffer()), asset.digest);
    },
  });
}

function verifyAssets(get, cookie) {
  return Promise.all(assets.flatMap(asset => [
    checkAsset(get, asset, asset.path, /must-revalidate/, cookie),
    checkAsset(get, asset, immutable(asset), /immutable/, cookie),
  ]));
}

function verifySignedOutBoundaries(get) {
  return Promise.all([
    get(admin, adminPage, { status: 302, cache: /no-store/, location: '/signin' }),
    get(admin, segments, {
      status: 401, type: /application\/json/, cache: /no-store/,
      async read(response, url) {
        const body = await response.json();
        assert.equal(body.code, 'unauthenticated', url);
        assert.deepEqual(Object.keys(body).sort(), ['code', 'message'], url);
      },
    }),
    get(retail, segments, { status: 404 }),
    ...assets.flatMap(asset => [asset.path, immutable(asset)].map(path => get(retail, path, { status: 404 }))),
  ]);
}

async function verifyAdminFixture(appRoot, revision) {
  verifyPins(revision);
  const { startEditorFixture } = await import(pathToFileURL(resolve(appRoot, 'test/editor-integration-fixture.mjs')).href);
  const fixture = await startEditorFixture();
  const get = makeGet((url, init) => fixture.runtime.dispatchFetch(url.href, init));
  try {
    await get(admin, adminPage, {
      status: 200, type: /text\/html/, cache: /no-store/, cookie: fixture.cookie,
      async read(response, url) {
        const html = await response.text();
        verifyRevision(html, revision, url);
        verifyCrmRegistration(html, immutable);
      },
    });
    await verifyAssets(get, fixture.cookie);
    await verifySignedOutBoundaries(get);
  } finally {
    await fixture.stop();
  }
  console.log('Verified the authenticated local Admin page registers the reviewed immutable CRM assets and the signed-out boundary holds.');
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
  console.log('Verified the public staff sign-in revision, the raw and immutable Admin CRM assets, and signed-out Admin access boundaries for ' + revision);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === '--package') {
    await verifyAssetPackage(process.argv[3], process.argv[4]);
  } else if (process.argv[2] === '--fixture') {
    await verifyAdminFixture(process.argv[3], process.argv[4]);
  } else {
    await verifyLiveRelease(process.argv[2]);
  }
}
