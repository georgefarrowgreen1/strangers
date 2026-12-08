import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const staff = 'https://staffstrangerscoffee.com';
const trade = 'https://strangerscoffee.trade';
const retail = 'https://preview.staffstrangerscoffee.com';
const otherStaffApps = ['https://admin.staffstrangerscoffee.com', 'https://rota.staffstrangerscoffee.com'];
const graph = '5b2d55f5239cb8632bdc';
const todayId = 'daf083a8c2e763273be3';
const todayPath = '/diary/today.js';
const todayRelease = `/_releases/${todayId}${todayPath}`;
const todayHash = '774a1dd6f20417d4dd049575a2f6f494caffa7b9c23e15adc60648d9087d078b';
const signinRelease = `/_releases/${graph}/signin.js`;
const staffDataRoutes = ['/api/db/query', '/api/db/get', '/api/changes', '/api/live'];

function verifyPins(revision) {
  assert.match(revision ?? '', /^[a-f0-9]{40}$/, 'Pass the application SHA.');
  for (const id of [graph, todayId]) assert.match(id, /^[a-f0-9]{20}$/, 'Use the reviewed asset path.');
  assert.match(todayHash, /^[a-f0-9]{64}$/, 'Use the reviewed Today script digest.');
}

function verifyTodayBytes(path, bytes) {
  assert.equal(createHash('sha256').update(bytes).digest('hex'), todayHash, `Asset digest for ${path}`);
}

async function verifyAssetPackage(assetRoot, revision) {
  verifyPins(revision);
  const manifest = JSON.parse(await readFile(join(assetRoot, '_releases/manifest.json'), 'utf8'));
  assert.equal(manifest.source, revision, 'Source revision in the built asset manifest');
  assert.equal(manifest.current, graph, 'Built asset graph');
  for (const [path, id] of [[todayPath, todayId], ['/signin.js', graph]]) {
    assert.ok(manifest.files.includes(path), `Missing built asset ${path}`);
    assert.equal(manifest.byContent[path] ?? manifest.current, id, `Versioned path for ${path}`);
  }
  const html = await readFile(join(assetRoot, 'index.html'), 'utf8');
  assert.match(html, /<script\b[^>]*\ssrc="\/diary\/today\.js"[^>]*>/, 'Staff home loads the Today script');
  await Promise.all([todayPath, todayRelease].map(async path => {
    verifyTodayBytes(path, await readFile(join(assetRoot, path.slice(1))));
  }));
  console.log('Verified the reviewed Staff Today script in the built asset package for ' + revision);
}

export async function verifyLiveRelease(revision, request = fetch) {
  verifyPins(revision);
  const get = (origin, path) => request(new URL(path, origin), {
    method: 'GET', redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(15000),
  });

  async function checkSignin() {
    const url = staff + '/signin';
    const response = await get(staff, '/signin');
    try {
      assert.equal(response.status, 200, url);
      assert.match(response.headers.get('content-type') ?? '', /text\/html/, url);
      assert.match(response.headers.get('cache-control') ?? '', /no-store/, url);
      assert.equal(response.headers.get('set-cookie'), null, url);
      const html = await response.text();
      assert.ok(html.includes(`<meta name="sc-release" content="${revision}">`), 'Release marker on ' + url);
      const scripts = [...html.matchAll(/<script\b[^>]*\ssrc="([^"]+)"[^>]*>/g)].map(match => match[1]);
      assert.ok(scripts.includes(signinRelease), 'Sign-in script graph on ' + url);
    } finally {
      if (!response.bodyUsed) await response.body?.cancel();
    }
  }

  async function checkAsset(path, cacheControl) {
    const url = staff + path;
    const response = await get(staff, path);
    try {
      assert.equal(response.status, 200, url);
      assert.match(response.headers.get('content-type') ?? '', /javascript/, url);
      assert.match(response.headers.get('cache-control') ?? '', cacheControl, url);
      assert.equal(response.headers.get('set-cookie'), null, url);
      verifyTodayBytes(path, Buffer.from(await response.arrayBuffer()));
    } finally {
      if (!response.bodyUsed) await response.body?.cancel();
    }
  }

  async function checkBoundary(origin, path, status, { location = null, code = null } = {}) {
    const url = origin + path;
    const response = await get(origin, path);
    try {
      assert.equal(response.status, status, url);
      if (location || code) assert.match(response.headers.get('cache-control') ?? '', /no-store/, url);
      assert.equal(response.headers.get('location'), location, url);
      assert.equal(response.headers.get('set-cookie'), null, url);
      if (code) {
        assert.match(response.headers.get('content-type') ?? '', /application\/json/, url);
        const error = await response.json();
        assert.equal(error.code, code, url);
        assert.deepEqual(Object.keys(error).sort(), ['code', 'message'], url);
      }
    } finally {
      if (!response.bodyUsed) await response.body?.cancel();
    }
  }

  for (let attempt = 0; ; attempt++) {
    try {
      await Promise.all([
        checkSignin(),
        checkAsset(todayPath, /must-revalidate/),
        checkAsset(todayRelease, /immutable/),
      ]);
      break;
    } catch (error) {
      if (attempt >= 5) throw error;
      await pause(5000);
    }
  }
  await Promise.all([
    checkBoundary(staff, '/', 302, { location: '/signin' }),
    checkBoundary(staff, '/index.html', 302, { location: '/signin?next=%2Findex.html' }),
    ...staffDataRoutes.map(path => checkBoundary(staff, path, 401, { code: 'unauthenticated' })),
    ...staffDataRoutes.map(path => checkBoundary(trade, path, 404, { code: 'not_found' })),
    ...[...otherStaffApps, trade, retail].map(origin => checkBoundary(origin, todayRelease, 404)),
    ...[...staffDataRoutes, todayPath].map(path => checkBoundary(retail, path, 404)),
  ]);
  console.log('Verified the Staff sign-in revision, raw and immutable Today script, and signed-out Staff data boundaries for ' + revision);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === '--package') {
    await verifyAssetPackage(process.argv[3], process.argv[4]);
  } else {
    await verifyLiveRelease(process.argv[2]);
  }
}
