import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { assetChecks, verifyAssetManifest, verifyAssetPins, verifyPublicAsset } from './production-audit-live-check.mjs';

const previous = 'reviewed previous bytes';
const current = 'reviewed current bytes';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const unversioned = {
  origin: 'https://rota.staffstrangerscoffee.com',
  path: '/rota/staffing.js',
  digest: digest(current),
  previousDigest: digest(previous),
  cache: /must-revalidate/,
};

const graph = '1'.repeat(20);
const priorGraph = '2'.repeat(20);
const link = '3'.repeat(20);
const assetPin = {
  path: unversioned.path,
  currentLink: link,
  retainedLink: link,
  currentDigest: digest(current),
  retainedDigest: digest(current),
  currentRawDigest: digest('unversioned bytes'),
  retainedRawDigest: digest('unversioned bytes'),
};
const matchingPins = { current: graph, retained: graph, reviewed: [assetPin] };

test('matching graph pins require explicit opt-in and normal rollover uses distinct graphs', () => {
  assert.throws(() => verifyAssetPins(matchingPins), /require --require-identical-assets/);
  assert.doesNotThrow(() => verifyAssetPins(matchingPins, true));

  const distinctPins = { ...matchingPins, retained: priorGraph };
  assert.doesNotThrow(() => verifyAssetPins(distinctPins));
  assert.throws(() => verifyAssetPins(distinctPins, true), /require matching browser asset graphs/);
});

test('matching graph pins reject missing or mismatched fingerprints and immutable or unversioned digests', () => {
  for (const [overrides, message] of [
    [{ retainedLink: priorGraph }, /Identical asset fingerprints/],
    [{ retainedLink: undefined }, /Identical asset fingerprints/],
    [{ retainedDigest: digest(previous) }, /Shared immutable asset digest/],
    [{ retainedDigest: undefined }, /Shared immutable asset digest/],
    [{ retainedRawDigest: digest(previous) }, /Identical unversioned asset digest/],
    [{ retainedRawDigest: undefined }, /Identical unversioned asset digest/],
  ]) {
    assert.throws(() => verifyAssetPins({ ...matchingPins, reviewed: [{ ...assetPin, ...overrides }] }, true), message);
  }
  const defaultPin = { path: assetPin.path, currentDigest: assetPin.currentDigest, retainedDigest: assetPin.retainedDigest };
  assert.doesNotThrow(() => verifyAssetPins({ ...matchingPins, reviewed: [defaultPin] }, true));
});

test('a removed browser asset keeps only its reviewed immutable digest', () => {
  const removed = { path: '/consumer-preview/assets/norwich-icons.js', retainedOnly: true, retainedDigest: digest(previous) };
  const pins = { current: graph, retained: priorGraph };
  assert.doesNotThrow(() => verifyAssetPins({ ...pins, reviewed: [removed] }));
  assert.throws(() => verifyAssetPins({ ...pins, reviewed: [{ ...removed, retainedDigest: undefined }] }), /Previous digest/);
  assert.throws(() => verifyAssetPins({ ...pins, reviewed: [{ ...removed, currentDigest: digest(current) }] }), /Removed asset has a current digest/);
  assert.throws(() => verifyAssetPins({ ...pins, retained: graph, reviewed: [removed] }, true), /require a current asset/);
});

test('the package verifies content routes and application graph routes independently', () => {
  const newerGraph = '4'.repeat(20);
  const olderGraph = '5'.repeat(20);
  const adminLink = '6'.repeat(20);
  const previousAdminLink = '7'.repeat(20);
  const fontPath = '/consumer-preview/assets/nunito-sans.woff2';
  const fontDigest = digest('woff2 bytes');
  const script = { ...assetPin, origin: 'https://staffstrangerscoffee.com', path: '/shared/example.js',
    currentGraphLink: newerGraph, retainedGraphLink: olderGraph,
    currentGraphDigest: digest('application graph'), retainedGraphDigest: digest('previous application graph'),
    currentAdminLink: adminLink, currentAdminDigest: digest('Admin profile'),
    retainedAdminLink: previousAdminLink, retainedAdminDigest: digest('previous Admin profile') };
  const font = { path: fontPath, type: /font\/woff2/, digest: fontDigest, currentGraphLink: newerGraph, currentGraphDigest: fontDigest };
  const pins = { current: graph, retained: priorGraph, reviewed: [script], staticAssets: [font] };
  const source = 'a'.repeat(40);
  const manifest = { source, current: graph, previous: priorGraph, retained: [graph, priorGraph],
    files: [script.path, fontPath], byContent: { [script.path]: link },
    byGraph: { [script.path]: newerGraph, [fontPath]: newerGraph }, byAdmin: { [script.path]: adminLink },
    retainedGraphIds: [newerGraph, olderGraph] };
  assert.doesNotThrow(() => verifyAssetPins(pins));
  assert.doesNotThrow(() => verifyAssetManifest(manifest, source, pins));
  assert.throws(() => verifyAssetManifest({ ...manifest, byContent: {} }, source, pins), /Browser asset fingerprint/);
  assert.throws(() => verifyAssetManifest({ ...manifest, byGraph: { [script.path]: newerGraph } }, source, pins), /Application graph fingerprint/);
  assert.throws(() => verifyAssetManifest({ ...manifest, byAdmin: {} }, source, pins), /Admin profile fingerprint/);
  assert.throws(() => verifyAssetManifest({ ...manifest, files: [script.path] }, source, pins), /Built application graph asset/);
  assert.throws(() => verifyAssetManifest({ ...manifest, retainedGraphIds: [newerGraph] }, source, pins), /Packaged application graph/);
  assert.throws(() => verifyAssetPins({ ...pins, reviewed: [{ ...script, retainedGraphDigest: undefined }] }), /Application graph digest/);
  for (const [id, hash, propagation] of [[graph, script.currentDigest, true], [link, script.currentDigest, false],
    [priorGraph, script.retainedDigest, false], [newerGraph, script.currentGraphDigest, true], [olderGraph, script.retainedGraphDigest, false],
    [adminLink, script.currentAdminDigest, true], [previousAdminLink, script.retainedAdminDigest, false]]) {
    const check = assetChecks(pins).find(asset => asset.path === `/_releases/${id}${script.path}`);
    assert.equal(check.digest, hash);
    assert.equal(check.propagation, propagation);
  }
  const fontChecks = assetChecks(pins).filter(check => check.path.endsWith(fontPath));
  assert.deepEqual(fontChecks.map(check => [check.path, check.digest, check.type]), [
    [fontPath, fontDigest, /font\/woff2/], [`/_releases/${newerGraph}${fontPath}`, fontDigest, /font\/woff2/],
  ]);
  assert.throws(() => assetChecks({ ...pins, reviewed: [{ ...script, retainedGraphLink: newerGraph }] }), /Shared immutable asset digest/);
});

test('legacy manifests need no graph fields and identical legacy ids cannot mask an application graph change', () => {
  const source = 'b'.repeat(40);
  const pins = { ...matchingPins, retained: priorGraph };
  const legacy = { source, current: graph, previous: priorGraph, retained: [graph, priorGraph], files: [assetPin.path],
    byContent: { [assetPin.path]: link } };
  assert.doesNotThrow(() => verifyAssetManifest(legacy, source, pins));
  assert.throws(() => verifyAssetManifest({ ...legacy, byGraph: { [assetPin.path]: link } }, source, pins), /Application graph fingerprint/);
  const changedGraph = { ...assetPin, currentGraphLink: graph, currentGraphDigest: digest('graph bytes') };
  assert.throws(() => verifyAssetPins({ ...matchingPins, reviewed: [changedGraph] }, true), /Identical application graph pins/);
});

function fixture(responses) {
  const calls = [];
  const waits = [];
  let elapsed = 0;
  const request = async (url, options) => {
    assert.equal(options.method, 'GET');
    assert.equal(options.cache, 'no-store');
    assert.equal(options.redirect, 'manual');
    const next = responses[Math.min(calls.length, responses.length - 1)];
    calls.push(url.pathname);
    const { body, status, headers } = typeof next === 'string' ? { body: next } : next;
    return new Response(body, {
      status,
      headers: {
        'content-type': 'text/javascript',
        'cache-control': 'public, max-age=0, must-revalidate',
        'x-robots-tag': 'noindex',
        ...headers,
      },
    });
  };
  return {
    request, calls, waits,
    retry: {
      now: () => elapsed, duration: 90_000, interval: 5_000,
      async wait(delay) {
        waits.push(delay);
        elapsed += delay;
      },
    },
  };
}

test('a live unversioned asset succeeds once its known prior bytes give way to the current digest', async () => {
  const { request, retry, calls, waits } = fixture([previous, previous, current]);
  await verifyPublicAsset(request, unversioned, retry);
  assert.deepEqual(calls, Array(3).fill(unversioned.path));
  assert.deepEqual(waits, [5_000, 5_000]);
});

test('the known prior digest fails at the end of the bounded rollout window', async () => {
  const { request, retry, calls, waits } = fixture([previous]);
  await assert.rejects(verifyPublicAsset(request, unversioned, retry), /Asset digest for \/rota\/staffing\.js/);
  assert.equal(calls.length, 18);
  assert.equal(waits.length, 17);
  assert.ok(retry.now() < retry.duration);
  assert.ok(retry.now() + retry.interval >= retry.duration);
});

test('a digest outside the reviewed pair fails on the first response with those bytes', async () => {
  const { request, retry, calls, waits } = fixture([previous, 'unexpected bytes', current]);
  await assert.rejects(verifyPublicAsset(request, unversioned, retry), /Asset digest/);
  assert.equal(calls.length, 2);
  assert.deepEqual(waits, [5_000]);
});

test('fixture and immutable asset verification fail immediately on prior bytes', async () => {
  const local = fixture([previous, current]);
  await assert.rejects(verifyPublicAsset(local.request, unversioned), /Asset digest/);
  assert.equal(local.calls.length, 1);

  const immutable = fixture([{ body: previous, headers: { 'cache-control': 'public, immutable' } }, current]);
  await assert.rejects(verifyPublicAsset(immutable.request, {
    ...unversioned, path: '/_releases/reviewed/rota/staffing.js', cache: /immutable/,
  }, immutable.retry), /Asset digest/);
  assert.equal(immutable.calls.length, 1);
  assert.deepEqual(immutable.waits, []);
});

test('a matching prior digest cannot make failed response checks retryable', async () => {
  for (const next of [
    { status: 401 },
    { headers: { 'cache-control': 'private, no-store' } },
    { headers: { 'set-cookie': 'example=1' } },
    { headers: { 'access-control-allow-origin': '*' } },
  ]) {
    const { request, retry, calls, waits } = fixture([{ body: previous, ...next }, current]);
    await assert.rejects(verifyPublicAsset(request, unversioned, retry));
    assert.equal(calls.length, 1);
    assert.deepEqual(waits, []);
  }
});

const newImmutable = {
  ...unversioned,
  path: '/_releases/current/rota/staffing-plan.js',
  previousDigest: undefined,
  cache: /immutable/,
  propagation: true,
};
const pendingAsset = { status: 404, headers: { 'content-type': 'text/plain', 'cache-control': 'no-store' } };
const immutableCurrent = { body: current, headers: { 'cache-control': 'public, immutable' } };

test('a newly published URL retries live 404 responses until the exact immutable asset is served', async () => {
  const { request, retry, calls, waits } = fixture([pendingAsset, pendingAsset, immutableCurrent]);
  await verifyPublicAsset(request, newImmutable, retry);
  assert.deepEqual(calls, Array(3).fill(newImmutable.path));
  assert.deepEqual(waits, [5_000, 5_000]);
});

test('a newly published URL still fails if it is missing after the rollout window', async () => {
  const { request, retry, calls, waits } = fixture([pendingAsset]);
  await assert.rejects(verifyPublicAsset(request, newImmutable, retry), /HTTP 404 verifying expected asset/);
  assert.equal(calls.length, 18);
  assert.equal(waits.length, 17);
});

test('the first successful status after a 404 must match every header and the exact digest', async () => {
  for (const next of [
    { ...immutableCurrent, body: previous },
    { ...immutableCurrent, headers: { 'cache-control': 'no-store' } },
    { ...immutableCurrent, headers: { ...immutableCurrent.headers, 'set-cookie': 'unexpected' } },
  ]) {
    const { request, retry, calls, waits } = fixture([pendingAsset, next, immutableCurrent]);
    await assert.rejects(verifyPublicAsset(request, newImmutable, retry));
    assert.equal(calls.length, 2);
    assert.deepEqual(waits, [5_000]);
  }
});

test('retained assets, local package fixtures, and 404 access-header failures do not retry', async () => {
  for (const [asset, local, response] of [
    [{ ...newImmutable, propagation: false }, false, pendingAsset],
    [newImmutable, true, pendingAsset],
    [newImmutable, false, { ...pendingAsset, headers: { 'set-cookie': 'unexpected' } }],
  ]) {
    const { request, retry, calls, waits } = fixture([response, immutableCurrent]);
    await assert.rejects(verifyPublicAsset(request, asset, local ? undefined : retry));
    assert.equal(calls.length, 1);
    assert.deepEqual(waits, []);
  }
});
