import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const staff = 'https://staffstrangerscoffee.com';
const admin = 'https://admin.staffstrangerscoffee.com';
const trade = 'https://strangerscoffee.trade';
const retail = 'https://preview.staffstrangerscoffee.com';
const graph = '7160f4ee4522344f1839';
const collectionScript = '/admin/consumer-collection.js';
const collectionStyle = '/admin/consumer.css';
const adminAssets = [
  { path: collectionScript, id: graph, type: /javascript/,
    raw: '4936c07e9360e99db70f8a3256a2936a559ccf28356fe8b3456f258e68f5159b', immutable: '4936c07e9360e99db70f8a3256a2936a559ccf28356fe8b3456f258e68f5159b' },
  { path: collectionStyle, id: 'd3dda19255e3e27b39b4', type: /text\/css/,
    raw: '1f05194245f759b156357ec0edbd2828b1d8fc0a48311a9f6dfd842043bbc461', immutable: '1f05194245f759b156357ec0edbd2828b1d8fc0a48311a9f6dfd842043bbc461' },
];
const versionedPath = (path, id = graph) => `/_releases/${id}${path}`;
const assets = adminAssets.flatMap(({ path, id, type, raw, immutable }) => [
  [path, raw, type],
  [versionedPath(path, id), immutable, type],
]);
const signinScript = '/signin.js';
const checkoutScript = '/consumer-preview/assets/app.js';
const adminCollection = '/api/admin/consumer/collection';
const retailCollection = '/api/retail/collection';
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const closedStatuses = new Set(['unavailable', 'closed', 'holiday-closed', 'closed-today']);

function verifyPins(revision) {
  assert.match(revision ?? '', /^[a-f0-9]{40}$/, 'Pass the application SHA.');
  assert.match(graph, /^[a-f0-9]{20}$/, 'Use the reviewed asset graph.');
  for (const { path, id } of adminAssets) assert.match(id, /^[a-f0-9]{20}$/, `Reviewed asset path for ${path}`);
  for (const [path, digest] of assets) assert.match(digest, /^[a-f0-9]{64}$/, `Reviewed digest for ${path}`);
}

function verifyAssetBytes(path, bytes, digest) {
  assert.equal(createHash('sha256').update(bytes).digest('hex'), digest, `Asset digest for ${path}`);
}

async function verifyAssetPackage(assetRoot, revision) {
  verifyPins(revision);
  const manifest = JSON.parse(await readFile(join(assetRoot, '_releases/manifest.json'), 'utf8'));
  assert.equal(manifest.source, revision, 'Source revision in the built asset manifest');
  assert.equal(manifest.current, graph, 'Built asset graph');
  for (const { path, id } of [...adminAssets, { path: signinScript, id: graph }, { path: checkoutScript, id: graph }]) {
    assert.ok(manifest.files.includes(path), `Missing built asset ${path}`);
    assert.equal(manifest.byContent[path] ?? manifest.current, id, `Versioned path for ${path}`);
  }
  const html = await readFile(join(assetRoot, 'admin/index.html'), 'utf8');
  assert.match(html, /<script\b[^>]*\sdata-sc-module="AdminConsumerCollection"\s+data-sc-group="consumer"\s+src="\/admin\/consumer-collection\.js"[^>]*>/,
    'The Admin shell registers the Collection script with the Consumer group');
  assert.match(html, /<template\s+data-sc-group="consumer">\s*<link\s+rel="stylesheet"\s+href="\/admin\/consumer\.css">\s*<\/template>/,
    'The Admin shell registers the Consumer stylesheet');
  await Promise.all(assets.map(async ([path, digest]) => {
    verifyAssetBytes(path, await readFile(join(assetRoot, path.slice(1))), digest);
  }));
  console.log('Verified the reviewed Café collection script and stylesheet in the built asset package for ' + revision);
}

export async function verifyLiveRelease(revision, request = fetch) {
  verifyPins(revision);
  const marker = `<meta name="sc-release" content="${revision}">`;

  async function check(origin, path, status, { type, cache, location = null, body } = {}) {
    const url = new URL(path, origin);
    const response = await request(url, {
      method: 'GET', redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(15000),
    });
    try {
      assert.equal(response.status, status, url.href);
      if (type) assert.match(response.headers.get('content-type') ?? '', type, url.href);
      if (cache) assert.match(response.headers.get('cache-control') ?? '', cache, url.href);
      assert.equal(response.headers.get('location'), location, url.href);
      assert.equal(response.headers.get('set-cookie'), null, url.href);
      if (body) await body(response, url.href);
    } finally {
      if (!response.bodyUsed) await response.body?.cancel();
    }
  }

  function page(origin, path, script) {
    return check(origin, path, 200, {
      type: /text\/html/, cache: /no-store/,
      async body(response, url) {
        const html = await response.text();
        assert.ok(html.includes(marker), 'Release marker on ' + url);
        const scripts = [...html.matchAll(/<script\b[^>]*\ssrc="([^"]+)"/g)].map(match => match[1]);
        assert.ok(scripts.includes(versionedPath(script)), 'Reviewed script graph on ' + url);
      },
    });
  }

  function boundary(origin, path, status, code) {
    return check(origin, path, status, {
      type: /application\/json/, cache: /no-store/,
      async body(response, url) {
        const error = await response.json();
        assert.equal(error.code, code, url);
        assert.deepEqual(Object.keys(error).sort(), ['code', 'message'], url);
      },
    });
  }

  for (let attempt = 0; ; attempt++) {
    try {
      await Promise.all([
        page(staff, '/signin', signinScript),
        page(retail, '/checkout/?fulfilment=collection', checkoutScript),
        ...assets.map(([path, digest, type]) => check(admin, path, 200, {
          type, cache: path.startsWith('/_releases/') ? /immutable/ : /must-revalidate/,
          async body(response) {
            verifyAssetBytes(path, Buffer.from(await response.arrayBuffer()), digest);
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
    check(admin, '/', 302, { cache: /no-store/, location: '/signin' }),
    check(admin, '/admin/index.html', 302, { cache: /no-store/, location: '/signin?next=%2Fadmin%2Findex.html' }),
    boundary(admin, adminCollection, 401, 'unauthenticated'),
    boundary(trade, adminCollection, 404, 'not_found'),
    check(retail, adminCollection, 404),
    ...assets.map(([path]) => check(retail, path, 404)),
    check(admin, retailCollection, 404),
    check(retail, retailCollection, 200, {
      type: /application\/json/, cache: /no-store/,
      async body(response, url) {
        const { date, today, cafes } = await response.json();
        assert.match(date, datePattern, url);
        assert.match(today, datePattern, url);
        assert.ok(Array.isArray(cafes) && cafes.length > 0, url);
        for (const cafe of cafes) {
          assert.match(cafe.id, /^[a-z0-9-]+$/, url);
          assert.ok(Number.isSafeInteger(cafe.version) && cafe.version >= 0, url);
          if (cafe.status === 'open') {
            assert.match(cafe.opens, timePattern, url);
            assert.match(cafe.closes, timePattern, url);
          } else {
            assert.ok(closedStatuses.has(cafe.status), url);
          }
        }
      },
    }),
    check(retail, retailCollection + '?date=invalid', 400, {
      type: /application\/json/, cache: /no-store/,
      async body(response, url) {
        assert.equal((await response.json()).error, 'invalid_collection_date', url);
      },
    }),
  ]);
  console.log('Verified live Café collection assets, Admin authentication, and retail checkout availability for ' + revision);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === '--package') {
    await verifyAssetPackage(process.argv[3], process.argv[4]);
  } else {
    await verifyLiveRelease(process.argv[2]);
  }
}
