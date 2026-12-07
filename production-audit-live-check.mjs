import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';

const revision = process.argv[2];
assert.match(revision ?? '', /^[a-f0-9]{40}$/, 'Pass the merged application SHA.');
const origin = 'https://staffstrangerscoffee.com';
const graph = '6f80d465fee666921d58';
const assets = [
  {
    "path": "/claude-shim.js",
    "versionedPath": "/_releases/144b851c02c1026c25b9/claude-shim.js",
    "rawHash": "c786b777cdf7874ff721f4c619ef0c1825ca910cd5be2941a8953babd25c61ce",
    "versionedHash": "c786b777cdf7874ff721f4c619ef0c1825ca910cd5be2941a8953babd25c61ce"
  },
  {
    "path": "/diary/core.js",
    "versionedPath": "/_releases/6dc063bdca028c752ece/diary/core.js",
    "rawHash": "f7ac267d03c998483722e973c9a829047b03ef3d8adff41733b8d70de22e1842",
    "versionedHash": "f7ac267d03c998483722e973c9a829047b03ef3d8adff41733b8d70de22e1842"
  },
  {
    "path": "/diary/records.js",
    "versionedPath": "/_releases/b712c4674c0f11f3c934/diary/records.js",
    "rawHash": "5e6b19a0c78ee3c97a10416bf0f8fd87502ec654a0968df8af6bacde743aa6c3",
    "versionedHash": "5e6b19a0c78ee3c97a10416bf0f8fd87502ec654a0968df8af6bacde743aa6c3"
  },
  {
    "path": "/diary/shell.js",
    "versionedPath": "/_releases/f73c0511d9dcce1791df/diary/shell.js",
    "rawHash": "a5b35a30de2309e395731304b007394858c6c81649bfe1012dbd1e9f6b91c844",
    "versionedHash": "a5b35a30de2309e395731304b007394858c6c81649bfe1012dbd1e9f6b91c844"
  }
];
assert.match(graph, /^[a-f0-9]{20}$/);
assert.ok(Array.isArray(assets) && assets.length > 0, 'Pin the changed browser assets from the reviewed build.');

const get = path => fetch(new URL(path, origin), {
  method: 'GET', redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(15000),
});

async function checkRelease() {
  const signIn = await get('/signin');
  assert.equal(signIn.status, 200);
  assert.match(signIn.headers.get('content-type') ?? '', /text\/html/);
  const html = await signIn.text();
  if (!html.includes('<meta name="sc-release" content="' + revision + '">')) return false;
  assert.ok(html.includes('"/_releases/' + graph + '/signin.js"'), 'Expected the reviewed asset graph on Staff sign-in');

  for (const { path, versionedPath, rawHash, versionedHash } of assets) {
    const contentType = path.endsWith('.css') ? /text\/css/ : /javascript/;
    for (const [assetPath, hash] of [[path, rawHash], [versionedPath, versionedHash]]) {
      const response = await get(assetPath);
      if (assetPath === versionedPath && response.status === 404) {
        await response.body?.cancel();
        return false;
      }
      assert.equal(response.status, 200, assetPath);
      assert.match(response.headers.get('content-type') ?? '', contentType, assetPath);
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
assert.ok(verified, 'The Staff sign-in release and diary assets did not propagate within the release check window.');

const diary = await get('/');
assert.equal(diary.status, 302);
assert.equal(diary.headers.get('location'), '/signin');
assert.match(diary.headers.get('cache-control') ?? '', /no-store/);
await diary.body?.cancel();

for (const path of ['/api/db/query', '/api/db/poll', '/api/changes']) {
  const response = await get(path);
  assert.equal(response.status, 401, path);
  assert.equal((await response.json()).code, 'unauthenticated', path);
}

console.log('Verified the Staff Kitchen Diary asset and sign-in boundary for ' + revision);
