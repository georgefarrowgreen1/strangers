import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const staff = 'https://staffstrangerscoffee.com';
const admin = 'https://admin.staffstrangerscoffee.com';
const trade = 'https://strangerscoffee.trade';
const retail = 'https://preview.staffstrangerscoffee.com';
const otherStaffApps = [admin, 'https://rota.staffstrangerscoffee.com'];
const graph = '22a6db359e7af13af313';
const signinRelease = `/_releases/${graph}/signin.js`;
const assets = [
  { path: '/claude-shim.js', id: 'edd3855418698cf8751e', hash: 'fea5b9d1c020662e4cb5a22234b57b8494e7356f559c6f1c0688da6478603b91' },
  { path: '/diary/shell.js', id: '34c7618d4c5c903a1dc2', hash: '4adeca553b514126a3723ebe527ff748320095685c794c221b88f09152bf55ef' },
];
const staffDataRoutes = ['/api/db/query', '/api/db/get', '/api/changes', '/api/live'];
const editorStylesheet = {
  path: '/consumer-preview/assets/editor-render.css', id: graph, hash: 'e6fd7dd93206bd5ab95054c808516f683a4eba1d2c2cd85a72d871fd697f42e7',
};
const protectedEditorCss = '/api/admin/consumer/editor/assets/editor-render.css';
const editorCanvas = '/api/admin/consumer/editor/canvas?page=custom:release-asset-check';

const releasePath = ({ path, id }) => `/_releases/${id}${path}`;
const scriptPaths = html => [...html.matchAll(/<script\b[^>]*\ssrc="([^"]+)"[^>]*>/g)].map(match => match[1]);

function verifyPins(revision) {
  assert.match(revision ?? '', /^[a-f0-9]{40}$/, 'Pass the application SHA.');
  assert.match(graph, /^[a-f0-9]{20}$/, 'Use the reviewed asset graph.');
  for (const { path, id, hash } of [...assets, editorStylesheet]) {
    assert.match(id, /^[a-f0-9]{20}$/, `Use the reviewed asset path for ${path}`);
    assert.match(hash, /^[a-f0-9]{64}$/, `Use the reviewed asset digest for ${path}`);
  }
}

function verifyBytes(path, bytes, hash) {
  assert.equal(createHash('sha256').update(bytes).digest('hex'), hash, `Asset digest for ${path}`);
}

function verifyReleaseMarker(html, revision, page) {
  assert.ok(html.includes(`<meta name="sc-release" content="${revision}">`), `Release marker on ${page}`);
}

function verifyQueueStatusMount(html) {
  const status = html.match(/<div\b[^>]*\sid="connStatus"[^>]*>/)?.[0] ?? '';
  const banner = html.match(/<div\b[^>]*\sid="conn"[^>]*>/)?.[0] ?? '';
  assert.match(status, /\srole="status"/, 'Staff home has a live queue status');
  assert.match(banner, /\saria-hidden="true"/, 'The visual queue banner avoids duplicate announcements');
}

async function verifyAssetPackage(assetRoot, revision) {
  verifyPins(revision);
  const manifest = JSON.parse(await readFile(join(assetRoot, '_releases/manifest.json'), 'utf8'));
  assert.equal(manifest.source, revision, 'Source revision in the built asset manifest');
  assert.equal(manifest.current, graph, 'Built asset graph');
  assert.ok(manifest.files.includes('/signin.js'), 'Missing built sign-in script');
  assert.equal(manifest.byContent['/signin.js'] ?? manifest.current, graph, 'Versioned path for /signin.js');
  const html = await readFile(join(assetRoot, 'index.html'), 'utf8');
  verifyQueueStatusMount(html);
  const scripts = scriptPaths(html);
  for (const asset of assets) {
    assert.ok(manifest.files.includes(asset.path), `Missing built asset ${asset.path}`);
    assert.equal(manifest.byContent[asset.path] ?? manifest.current, asset.id, `Versioned path for ${asset.path}`);
    assert.ok(scripts.includes(asset.path), `Staff home loads ${asset.path}`);
  }
  assert.ok(manifest.files.includes(editorStylesheet.path), 'Missing the packaged editor stylesheet');
  assert.equal(manifest.byContent[editorStylesheet.path] ?? manifest.current, graph, 'Editor stylesheet release graph');
  for (const asset of [...assets, editorStylesheet]) {
    for (const path of [asset.path, releasePath(asset)]) {
      verifyBytes(path, await readFile(join(assetRoot, path.slice(1))), asset.hash);
    }
  }
  console.log('Verified the Staff queue assets and editor stylesheet in the built package for ' + revision);
}

function makeGet(request) {
  return (origin, path, headers) => request(new URL(path, origin), {
    method: 'GET', redirect: 'manual', cache: 'no-store', headers, signal: AbortSignal.timeout(15000),
  });
}

async function checkPage(get, origin, path, headers) {
  const page = origin + path;
  const response = await get(origin, path, headers);
  try {
    assert.equal(response.status, 200, page);
    assert.match(response.headers.get('content-type') ?? '', /text\/html/, page);
    assert.match(response.headers.get('cache-control') ?? '', /no-store/, page);
    if (!headers) assert.equal(response.headers.get('set-cookie'), null, page);
    return await response.text();
  } finally {
    if (!response.bodyUsed) await response.body?.cancel();
  }
}

async function checkAsset(get, origin, path, hash, cacheControl, { contentType = /javascript/, headers } = {}) {
  const page = origin + path;
  const response = await get(origin, path, headers);
  try {
    assert.equal(response.status, 200, page);
    assert.match(response.headers.get('content-type') ?? '', contentType, page);
    assert.match(response.headers.get('cache-control') ?? '', cacheControl, page);
    assert.equal(response.headers.get('set-cookie'), null, page);
    verifyBytes(path, Buffer.from(await response.arrayBuffer()), hash);
  } finally {
    if (!response.bodyUsed) await response.body?.cancel();
  }
}

async function checkBoundary(get, origin, path, status, { location = null, code = null } = {}) {
  const page = origin + path;
  const response = await get(origin, path);
  try {
    assert.equal(response.status, status, page);
    if (location || code) assert.match(response.headers.get('cache-control') ?? '', /no-store/, page);
    assert.equal(response.headers.get('location'), location, page);
    assert.equal(response.headers.get('set-cookie'), null, page);
    if (code) {
      assert.match(response.headers.get('content-type') ?? '', /application\/json/, page);
      const error = await response.json();
      assert.equal(error.code, code, page);
      assert.deepEqual(Object.keys(error).sort(), ['code', 'message'], page);
    }
  } finally {
    if (!response.bodyUsed) await response.body?.cancel();
  }
}

async function verifyStaffFixture(appRoot, revision) {
  verifyPins(revision);
  const { SETUP_CODE, startServer } = await import(pathToFileURL(resolve(appRoot, 'test/harness.mjs')).href);
  const server = await startServer();
  const get = makeGet(fetch);
  const post = async (path, data, cookie) => {
    const response = await fetch(new URL(path, server.base), {
      method: 'POST', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(data), signal: AbortSignal.timeout(15000),
    });
    const detail = await response.text();
    assert.ok(response.ok, `Local fixture ${path} (${response.status}): ${detail}`);
    return response.headers.getSetCookie().find(value => /^sfbb_session=[\w-]/.test(value))?.split(';')[0];
  };
  try {
    const adminCookie = await post('/api/auth/setup', {
      name: 'Queue Admin', username: 'queue-admin', password: 'fixture-admin-password', code: SETUP_CODE,
    });
    assert.ok(adminCookie, 'Local fixture issued an Admin session');
    await post('/api/admin/users', {
      name: 'Queue Staff', username: 'queue-staff', role: 'staff', password: 'fixture-temp-password',
      email: 'queue-staff@example.test',
    }, adminCookie);
    const cookie = await post('/api/auth/change', {
      username: 'queue-staff', password: 'fixture-temp-password', newPassword: 'fixture-staff-password',
    });
    assert.ok(cookie, 'Local fixture issued a Staff session');
    await checkBoundary(get, server.base, '/', 302, { location: '/signin' });
    const html = await checkPage(get, server.base, '/', { cookie });
    verifyReleaseMarker(html, revision, 'the local signed-in Staff page');
    verifyQueueStatusMount(html);
    const scripts = scriptPaths(html);
    for (const asset of assets) {
      const path = releasePath(asset);
      assert.deepEqual(scripts.filter(source => source.endsWith(asset.path)), [path], `Signed-in Staff loads ${path}`);
      await checkAsset(get, server.base, path, asset.hash, /immutable/);
    }
  } finally {
    await server.stop();
  }
  console.log('Verified the signed-in Staff page loads the reviewed immutable scripts in the local Worker.');
}

async function checkRetailStylesheet(get) {
  const options = { contentType: /text\/css/ };
  await Promise.all([
    checkAsset(get, retail, editorStylesheet.path, editorStylesheet.hash, /must-revalidate/, options),
    checkAsset(get, retail, releasePath(editorStylesheet), editorStylesheet.hash, /immutable/, options),
  ]);
}

async function checkEditorBoundary(get) {
  await Promise.all([protectedEditorCss, editorCanvas].flatMap(path => [
    checkBoundary(get, admin, path, 401, { code: 'unauthenticated' }),
    checkBoundary(get, retail, path, 404),
  ]));
}

async function verifyEditorFixture(appRoot, revision) {
  verifyPins(revision);
  const { startEditorFixture } = await import(pathToFileURL(resolve(appRoot, 'test/editor-integration-fixture.mjs')).href);
  const fixture = await startEditorFixture();
  const get = (origin, path, headers) => fixture.request(origin, path, 'GET', undefined, headers?.cookie);
  try {
    await Promise.all([checkRetailStylesheet(get), checkEditorBoundary(get)]);
    const headers = { cookie: fixture.cookie };
    const canvas = await checkPage(get, admin, editorCanvas, headers);
    const stylePaths = [...canvas.matchAll(/<link\b[^>]*\srel="stylesheet"[^>]*\shref="([^"]+)"/g)].map(match => match[1]);
    assert.ok(stylePaths.includes(protectedEditorCss), 'The authenticated custom canvas loads the protected stylesheet');
    await checkAsset(get, admin, protectedEditorCss, editorStylesheet.hash, /private, max-age=0, must-revalidate/, {
      contentType: /text\/css/, headers,
    });
  } finally {
    await fixture.stop();
  }
  console.log('Verified the Admin custom canvas mounts the reviewed stylesheet and the retail copies match.');
}

export async function verifyLiveRelease(revision, request = fetch) {
  verifyPins(revision);
  const get = makeGet(request);

  async function checkSignin() {
    const url = staff + '/signin';
    const html = await checkPage(get, staff, '/signin');
    verifyReleaseMarker(html, revision, url);
    assert.ok(scriptPaths(html).includes(signinRelease), `Sign-in script graph on ${url}`);
  }

  for (let attempt = 0; ; attempt++) {
    try {
      await Promise.all([
        checkSignin(),
        checkPage(get, retail, '/').then(html => verifyReleaseMarker(html, revision, retail + '/')),
        checkRetailStylesheet(get),
        ...assets.flatMap(asset => [
          checkAsset(get, staff, asset.path, asset.hash, /must-revalidate/),
          checkAsset(get, staff, releasePath(asset), asset.hash, /immutable/),
        ]),
      ]);
      break;
    } catch (error) {
      if (attempt >= 5) throw error;
      await pause(5000);
    }
  }
  await Promise.all([
    checkBoundary(get, staff, '/', 302, { location: '/signin' }),
    checkBoundary(get, staff, '/index.html', 302, { location: '/signin?next=%2Findex.html' }),
    ...staffDataRoutes.map(path => checkBoundary(get, staff, path, 401, { code: 'unauthenticated' })),
    ...staffDataRoutes.map(path => checkBoundary(get, trade, path, 404, { code: 'not_found' })),
    ...staffDataRoutes.map(path => checkBoundary(get, retail, path, 404)),
    ...assets.flatMap(asset => [
      ...[...otherStaffApps, trade, retail].map(origin => checkBoundary(get, origin, releasePath(asset), 404)),
      checkBoundary(get, retail, asset.path, 404),
    ]),
    checkEditorBoundary(get),
  ]);
  console.log('Verified Staff and Retail Preview revisions, raw and immutable Staff and editor assets, and signed-out boundaries for ' + revision);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === '--package') {
    await verifyAssetPackage(process.argv[3], process.argv[4]);
  } else if (process.argv[2] === '--fixture') {
    await verifyStaffFixture(process.argv[3], process.argv[4]);
    await verifyEditorFixture(process.argv[3], process.argv[4]);
  } else {
    await verifyLiveRelease(process.argv[2]);
  }
}
