import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const current = '53600c857b7f1033ff82';
const retained = '133bf1e143872b973997';
const trade = 'https://strangerscoffee.trade';
const staff = 'https://staffstrangerscoffee.com';
const admin = 'https://admin.staffstrangerscoffee.com';
const rota = 'https://rota.staffstrangerscoffee.com';
const retail = 'https://preview.staffstrangerscoffee.com';
const startup = '/admin/admin.js';
const workspace = '/admin/wholesale-invoice-workspace.js';
const feature = '/admin/wholesale-invoices.js';
const stylesheet = '/admin/wholesale-invoices.css';
const receiptsFeature = '/admin/payment-hub-receipts.js';
const allocationFeature = '/admin/payment-hub-allocation.js';
const quickbooksFeature = '/admin/quickbooks.js';
const historyFeature = '/admin/quickbooks-history.js';
const historyStylesheet = '/admin/quickbooks-history.css';
const receiptsRead = '/api/admin/wholesale/quickbooks/receipts';
const accountingReads = [
  receiptsRead,
  receiptsRead + '?status=unapplied',
  receiptsRead + '?status=decision',
  receiptsRead + '?status=ownership',
  receiptsRead + '?scope=internal',
  receiptsRead + '/export.csv?status=applied',
  receiptsRead + '/0?env=sandbox&realmId=0',
  receiptsRead + '/0/ownership?environment=production',
  receiptsRead + '/account-position/0?environment=production',
  receiptsRead + '/health?environment=production',
  '/api/admin/wholesale/quickbooks/history?environment=production',
  '/api/admin/wholesale/quickbooks/exports/0/review?environment=sandbox&realmId=0&remoteId=0',
  '/api/admin/wholesale/customers?paymentLink=1&q=fixture',
];
const version = (fingerprint, path) => `/_releases/${fingerprint}${path}`;
const reviewed = [
  { origin: admin, path: '/admin/admin.js',
    currentLink: '17be7a5d77d339ff66c9', currentDigest: '901e8f689198c828409c9377283eeda1737dec73b702af19bd32165ad52f50a8',
    retainedLink: '17be7a5d77d339ff66c9', retainedDigest: '901e8f689198c828409c9377283eeda1737dec73b702af19bd32165ad52f50a8',
  },
  { origin: admin, path: '/admin/wholesale.js',
    currentDigest: 'b0baf3cc635437cabe7bc89985d9f20b9ef48957fbf88f6b9241810bb6a912c8',
    retainedDigest: 'b0baf3cc635437cabe7bc89985d9f20b9ef48957fbf88f6b9241810bb6a912c8',
  },
  { origin: admin, path: '/admin/wholesale-invoice-workspace.js',
    currentDigest: '71da99f23d130a97196ff2327329f50e809ce30db1a5a15c15ed98e32bc6ef74',
    retainedDigest: '71da99f23d130a97196ff2327329f50e809ce30db1a5a15c15ed98e32bc6ef74',
  },
  { origin: admin, path: '/admin/wholesale-invoices.js',
    currentDigest: '7a4315e1268b2573384f8a4b59a38563608412bce2ad5b9f9a78986ade697e77',
    retainedDigest: '7a4315e1268b2573384f8a4b59a38563608412bce2ad5b9f9a78986ade697e77',
  },
  { origin: admin, path: '/admin/wholesale-invoices.css',
    currentLink: '05d3ee79a1c8aba415a7', currentDigest: '91dd7212a984835dd1e2d47b484bd37bebe8f1cdfb56eeb9bb7014e766f168a0',
    retainedLink: '05d3ee79a1c8aba415a7', retainedDigest: '91dd7212a984835dd1e2d47b484bd37bebe8f1cdfb56eeb9bb7014e766f168a0',
  },
  { origin: admin, path: '/admin/payment-hub-receipts.js',
    currentDigest: 'dc6dca9694e75ea56b1ad2c3b5730b510d269104e4dcaad6f80e189a6cfd14fc',
    retainedDigest: '5b79e7b7ea4346b0b037d0c99e4ae95881721e4723f6175d0dfd411e2a770e3c',
  },
  { origin: admin, path: '/admin/quickbooks.js',
    currentDigest: 'ff3f59faf2137e6dbe55efa124b82d92e486befcf2c1907950da03d68b439aa8',
    retainedDigest: 'ff3f59faf2137e6dbe55efa124b82d92e486befcf2c1907950da03d68b439aa8',
  },
  { origin: admin, path: '/admin/quickbooks-history.js',
    currentDigest: 'b9c3f994705dcb8e7c66721e2c758ccfdf1e846197892bc15616e0ce7380bb04',
    retainedDigest: '2243aa247e85b8725abd71034e06fe4d1363dd8305a468ffd5c83555f957d5f8',
  },
  { origin: admin, path: '/admin/quickbooks-history.css',
    currentLink: '911dd16a904f5b215e2e', currentDigest: 'b679356cac017d49f6c2f528dc01876a0f2f91ab1f8aada6a835e6c52c2000d7',
    retainedLink: '931b1c9a3043c85bdef0', retainedDigest: '0c3e2406ea382c080bac3eaa6617676643c43956a8d73cf03f2659edc5cc5223',
  },
  { origin: admin, path: '/admin/payroll-review.css',
    currentLink: '07915cfa7d5428fee0ad', currentDigest: '0a873b1a587c47c517cd6a15280761040bdaec6743bb5b22179df1dedaab27be',
    retainedLink: '07915cfa7d5428fee0ad', retainedDigest: '0a873b1a587c47c517cd6a15280761040bdaec6743bb5b22179df1dedaab27be',
  },
  { origin: admin, path: '/admin/wholesale-insights.css',
    currentLink: '6346b5b02a5341bd4395', currentDigest: 'd9b0beda6a90d5380c1d50c291f38a5459e3b73c03e1778c316d55c2288c56c9',
    retainedLink: '6346b5b02a5341bd4395', retainedDigest: 'd9b0beda6a90d5380c1d50c291f38a5459e3b73c03e1778c316d55c2288c56c9',
  },
  { origin: admin, path: '/admin/wholesale-insights.js',
    currentDigest: '6c4854d204334804cf4a61b3867d6f9557607659de0af08acd9471329890568a', currentRawDigest: '0471168d492c9b6dc789f66f34d109f9fef86840e9856df2da467b13e15c0a2e',
    retainedDigest: '6ffeb452829711c020a14c31e36b4fdd55acf99c111878365a5c7720f3c3d10f', retainedRawDigest: '0471168d492c9b6dc789f66f34d109f9fef86840e9856df2da467b13e15c0a2e',
  },
  { origin: admin, path: '/admin/wholesale-tabs.css',
    currentLink: '7b2ddc100fb00622ee24', currentDigest: '1618bef7e632d21a547aecf5d7168a015d8446e7c3c55814fc16cd279d9dec73',
    retainedLink: '7b2ddc100fb00622ee24', retainedDigest: '1618bef7e632d21a547aecf5d7168a015d8446e7c3c55814fc16cd279d9dec73',
  },
  { origin: admin, path: '/admin/wholesale-tabs.js',
    currentDigest: 'a9016857700ea5bdc8f6ddd198ac2199d25ada9bf4fc0a5d8a186c9fa32a1e25',
    retainedDigest: 'a9016857700ea5bdc8f6ddd198ac2199d25ada9bf4fc0a5d8a186c9fa32a1e25',
  },
  { origin: admin, path: '/shared/payroll-review.js',
    currentDigest: '93eb3a594ab67fcb8ce1006326249a0b9238d173c3432c68ce250dcdf55daa2c',
    retainedDigest: '93eb3a594ab67fcb8ce1006326249a0b9238d173c3432c68ce250dcdf55daa2c',
  },
  { origin: admin, path: '/admin/crm-account-billing.js',
    currentDigest: '6a303c62a5cc9f4fdc944e1ff9cffa1f47b7eb638922c5f6236a5959a00658b5',
    retainedDigest: '6a303c62a5cc9f4fdc944e1ff9cffa1f47b7eb638922c5f6236a5959a00658b5',
  },
  { origin: admin, path: '/admin/payment-hub-allocation.js',
    currentDigest: '21fc7133331e797c903f95c2d232d6049a340ff0edb41eb4cd1b73088f5016e0',
    retainedDigest: '21fc7133331e797c903f95c2d232d6049a340ff0edb41eb4cd1b73088f5016e0',
  },
  { origin: admin, path: '/admin/quickbooks-history-checks.js',
    currentDigest: '9879780e2849f8525281a1654df83fcb677bcf6874fee26990c5cebcfbf46c74',
    retainedDigest: '9879780e2849f8525281a1654df83fcb677bcf6874fee26990c5cebcfbf46c74',
  },
  { origin: admin, path: '/admin/wholesale-invoice-workflows.js',
    currentDigest: '18e05cf62c75872ca37b602f07053b2d8d2e7e3e8da04729f29d483c6fa6a8dd',
    retainedDigest: '18e05cf62c75872ca37b602f07053b2d8d2e7e3e8da04729f29d483c6fa6a8dd',
  },
  { origin: admin, path: '/admin/admin.css',
    currentLink: '91b79c14f4288c29f553', currentDigest: 'da5f36e421198db0201aa858df6ee4327619f0ce47b29ea6d37e4639a45e48ad',
    retainedLink: '91b79c14f4288c29f553', retainedDigest: 'da5f36e421198db0201aa858df6ee4327619f0ce47b29ea6d37e4639a45e48ad',
  },
  { origin: admin, path: '/admin/consumer-collection.js',
    currentDigest: 'f888ec2bf56dcbacb6a321b36861433d1fe088a5b8d9d2c61b219f430da766d0',
    retainedDigest: 'f888ec2bf56dcbacb6a321b36861433d1fe088a5b8d9d2c61b219f430da766d0',
  },
  { origin: admin, path: '/admin/consumer.js',
    currentDigest: '3044130aeb1514dfa11916703714909281933ae377290beac8c955386e4df629',
    retainedDigest: '3044130aeb1514dfa11916703714909281933ae377290beac8c955386e4df629',
  },
  { origin: admin, path: '/admin/sickness.js',
    currentDigest: '142cd37c8d6e5387276ba738dd5a26f127fe56f656f516635dd080f1e12dba04',
    retainedDigest: '142cd37c8d6e5387276ba738dd5a26f127fe56f656f516635dd080f1e12dba04',
  },
  { origin: admin, path: '/admin/sickness.css',
    currentLink: '6f8b80d44bfe994054f4', currentDigest: '0a55273860c8747c9bf86be8866ee8cc439c92a86d2b6b992984542c36d53039',
    retainedLink: '6f8b80d44bfe994054f4', retainedDigest: '0a55273860c8747c9bf86be8866ee8cc439c92a86d2b6b992984542c36d53039',
  },
  { origin: admin, path: '/admin/wholesale-shipping.js',
    currentDigest: 'c5f50b23d6787eff3708afc281cc1a386bb6cf1f9444d7704de18e7c91e287d0',
    retainedDigest: 'c5f50b23d6787eff3708afc281cc1a386bb6cf1f9444d7704de18e7c91e287d0',
  },
  { origin: admin, path: '/admin/wholesale-workspace.css',
    currentLink: '28e047cf53b7bde43e24', currentDigest: '263432c26eb4f14f1ef4809c3c25f906f902e29a1310812df2ae5f46cc2b04ae',
    retainedLink: '28e047cf53b7bde43e24', retainedDigest: '263432c26eb4f14f1ef4809c3c25f906f902e29a1310812df2ae5f46cc2b04ae',
  },
  { origin: admin, path: '/admin/workspace-team.css',
    currentLink: 'c23747a8a848eebd5902', currentDigest: '520955e1012199865c8dab9f93ecd61f732cd8e6db05cdbf27830e31e42acd72',
    retainedLink: 'c23747a8a848eebd5902', retainedDigest: '520955e1012199865c8dab9f93ecd61f732cd8e6db05cdbf27830e31e42acd72',
  },
  { origin: admin, path: '/shared/workspace-theme.css',
    currentLink: '701ec8118e46fa8da5c4', currentDigest: '39efc37e9166e9f28fb64fd5a4562f51f723d38fcf25b74889ee6af5657aee98',
    retainedLink: '701ec8118e46fa8da5c4', retainedDigest: '39efc37e9166e9f28fb64fd5a4562f51f723d38fcf25b74889ee6af5657aee98',
  },
  { origin: staff, path: '/diary/core.js',
    currentLink: '68a7beb9ecdb0566f8bc', currentDigest: '7128736c3abe8546851ddf58417bb2d7125cfdc2663410f3566aacd3d86d5e31',
    retainedLink: '68a7beb9ecdb0566f8bc', retainedDigest: '7128736c3abe8546851ddf58417bb2d7125cfdc2663410f3566aacd3d86d5e31',
  },
  { origin: staff, path: '/diary/setup.js',
    currentDigest: 'dd139a320146d1fb95476946051d672cf6107ad233e471a9c3e418b4215098a1',
    retainedDigest: 'dd139a320146d1fb95476946051d672cf6107ad233e471a9c3e418b4215098a1',
  },
  { origin: staff, path: '/diary/start.js',
    currentDigest: '836281d61b728ff0ba2db8bc17c77fe2a99ea7bd96a29294cf6b15d3333871c9',
    retainedDigest: '836281d61b728ff0ba2db8bc17c77fe2a99ea7bd96a29294cf6b15d3333871c9',
  },
  { origin: staff, path: '/diary/today.js',
    currentLink: 'ef20a9713af653faad06', currentDigest: '1b413fd5f2aab57a70e8c9f4564b89a2d6a8f4b9d7af0587ed8797ff3bc4c9c5',
    retainedLink: 'ef20a9713af653faad06', retainedDigest: '1b413fd5f2aab57a70e8c9f4564b89a2d6a8f4b9d7af0587ed8797ff3bc4c9c5',
  },
  { origin: staff, path: '/diary/week.js',
    currentDigest: 'dcd7565cbc0e1d0682b713445fac8aac46db69a5a3fee3b039552e4b70b3404a',
    retainedDigest: 'dcd7565cbc0e1d0682b713445fac8aac46db69a5a3fee3b039552e4b70b3404a',
  },
  { origin: staff, path: '/diary/workspace-refinements.css',
    currentLink: 'fe3a355b451bcb85394d', currentDigest: '86467a8ea0fd6bae543370f3d2212f9f6f7338a768d63585905a38468048321e',
    retainedLink: 'fe3a355b451bcb85394d', retainedDigest: '86467a8ea0fd6bae543370f3d2212f9f6f7338a768d63585905a38468048321e',
  },
  { origin: staff, path: '/orders/orders.js',
    currentLink: 'e06bacd05c9d07796a3f', currentDigest: 'b153f8cd7dce3d04e014333dc9acc88b9b1e8612d7971f3956421b271c0f94e4',
    retainedLink: 'e06bacd05c9d07796a3f', retainedDigest: 'b153f8cd7dce3d04e014333dc9acc88b9b1e8612d7971f3956421b271c0f94e4',
  },
  { origin: staff, path: '/orders/orders.css',
    currentLink: 'f4a64bdf7a52430c5e72', currentDigest: 'f42b54c07de9ccb2fae2b13b3bd9795b08d2ddfedc1c899ba2ec937b6b44a598',
    retainedLink: 'f4a64bdf7a52430c5e72', retainedDigest: 'f42b54c07de9ccb2fae2b13b3bd9795b08d2ddfedc1c899ba2ec937b6b44a598',
  },
  { origin: staff, path: '/shared/wholesale-preparation.css',
    currentLink: 'e046eab0683ea7729f2a', currentDigest: '061df89080d951f315f579d67425bbffcbe66cb468534dee38621a9b1ffbd8f2',
    retainedLink: 'e046eab0683ea7729f2a', retainedDigest: '061df89080d951f315f579d67425bbffcbe66cb468534dee38621a9b1ffbd8f2',
  },
  { origin: rota, path: '/rota/rota.js',
    currentDigest: 'c4ad0777441b55a8b23fb0067ef897be9d88ea95f2a37766347b4a5750cd7d21',
    retainedDigest: 'c4ad0777441b55a8b23fb0067ef897be9d88ea95f2a37766347b4a5750cd7d21',
  },
  { origin: rota, path: '/rota/rota.css',
    currentLink: '7dedce154d457e3b191d', currentDigest: 'f7d8f739c9482c7e17c02097caa77a9304b187a3c8cfc593a66bfe105d439975',
    retainedLink: '7dedce154d457e3b191d', retainedDigest: 'f7d8f739c9482c7e17c02097caa77a9304b187a3c8cfc593a66bfe105d439975',
  },
  { origin: rota, path: '/rota/leave.css',
    currentLink: '4a66976ca27dfcfcc420', currentDigest: '90ce11f165abee949e27881a592816ee4638e5a3cbafccade63756e2e1aab573',
    retainedLink: '4a66976ca27dfcfcc420', retainedDigest: '90ce11f165abee949e27881a592816ee4638e5a3cbafccade63756e2e1aab573',
  },
];
const assets = reviewed.flatMap(({ origin, path, currentLink = current, retainedLink = retained, currentDigest, retainedDigest,
  currentRawDigest = currentDigest, retainedRawDigest = retainedDigest }) => {
  const currentPaths = [...new Set([current, currentLink])].map(id => version(id, path));
  const retainedPaths = retainedDigest ? [...new Set([retained, retainedLink])].map(id => version(id, path)) : [];
  return [
    { origin, path, digest: currentRawDigest, previousDigest: retainedRawDigest, cache: /must-revalidate/ },
    ...currentPaths.map(path => ({ origin, path, digest: currentDigest, cache: /immutable/ })),
    ...retainedPaths.filter(path => !currentPaths.includes(path))
      .map(path => ({ origin, path, digest: retainedDigest, cache: /immutable/ })),
  ];
});

function pinnedAsset(path) {
  const entry = reviewed.find(asset => asset.path === path);
  return version(entry.currentLink ?? current, path);
}

function verifyPins(revision) {
  assert.match(revision ?? '', /^[a-f0-9]{40}$/, 'Pass the exact application SHA.');
  assert.match(current, /^[a-f0-9]{20}$/, 'Reviewed browser asset graph');
  assert.match(retained, /^[a-f0-9]{20}$/, 'Reviewed previous browser asset graph');
  assert.notEqual(current, retained);
  for (const { path, currentLink, retainedLink, currentDigest, retainedDigest, currentRawDigest, retainedRawDigest } of reviewed) {
    if (currentLink) assert.match(currentLink, /^[a-f0-9]{20}$/, 'Current fingerprint for ' + path);
    if (retainedLink) assert.match(retainedLink, /^[a-f0-9]{20}$/, 'Previous fingerprint for ' + path);
    assert.match(currentDigest, /^[a-f0-9]{64}$/, 'Current digest for ' + path);
    if (retainedDigest) assert.match(retainedDigest, /^[a-f0-9]{64}$/, 'Previous digest for ' + path);
    if (currentRawDigest) assert.match(currentRawDigest, /^[a-f0-9]{64}$/, 'Current unversioned digest for ' + path);
    if (retainedRawDigest) assert.match(retainedRawDigest, /^[a-f0-9]{64}$/, 'Previous unversioned digest for ' + path);
    if (currentLink && currentLink === retainedLink) assert.equal(currentDigest, retainedDigest, path);
  }
}

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

async function verifyAssetPackage(assetRoot, revision) {
  verifyPins(revision);
  const manifest = JSON.parse(await readFile(join(assetRoot, '_releases/manifest.json'), 'utf8'));
  assert.equal(manifest.source, revision, 'Built asset manifest revision');
  assert.equal(manifest.current, current, 'Built browser asset graph');
  assert.equal(manifest.previous, retained, 'Previous browser asset graph');
  assert.ok(manifest.retained.includes(retained), 'Previous browser asset graph is retained');
  for (const { path, currentLink = current } of reviewed) {
    assert.ok(manifest.files.includes(path), 'Built browser asset ' + path);
    assert.equal(manifest.byContent[path] ?? manifest.current, currentLink, 'Browser asset fingerprint ' + path);
  }
  await Promise.all(assets.map(async ({ path, digest }) => {
    assert.equal(sha256(await readFile(join(assetRoot, path.slice(1)))), digest, `Asset digest for ${path}`);
  }));
  console.log('Verified the exact package and current and retained Payment Hub, Staff and Admin assets.');
}

function makeGet(request) {
  return async (path, origin, status, { type, cache, location = null, headers, read, timeout = 15_000 } = {}) => {
    const url = new URL(path, origin);
    const response = await request(url, {
      method: 'GET', redirect: 'manual', cache: 'no-store', headers, signal: AbortSignal.timeout(timeout),
    });
    try {
      assert.equal(response.status, status, url.href);
      if (type) assert.match(response.headers.get('content-type') ?? '', type, url.href);
      if (cache) assert.match(response.headers.get('cache-control') ?? '', cache, url.href);
      assert.match(response.headers.get('x-robots-tag') ?? '', /noindex/, url.href);
      assert.equal(response.headers.get('location'), location, url.href);
      assert.equal(response.headers.get('access-control-allow-origin'), null, url.href);
      assert.equal(response.headers.get('set-cookie'), null, url.href);
      return await read?.(response, url.href);
    } finally {
      if (!response.bodyUsed) await response.body?.cancel();
    }
  };
}

export async function verifyPublicAsset(request, { origin, path, digest, previousDigest, cache }, liveRetry) {
  const get = makeGet(request);
  const options = {
    type: path.endsWith('.css') ? /text\/css/ : /javascript/, cache,
    async read(response) {
      return sha256(Buffer.from(await response.arrayBuffer()));
    },
  };
  const retry = previousDigest && !path.startsWith('/_releases/') ? liveRetry : null;
  const deadline = retry && retry.now() + retry.duration;
  let actual = await get(path, origin, 200, options);
  // During rollout an unversioned URL can briefly serve the exact bytes from the previous release.
  while (retry && actual === previousDigest && actual !== digest) {
    if (deadline - retry.now() <= retry.interval) break;
    await retry.wait(retry.interval);
    const remaining = Math.floor(deadline - retry.now());
    if (remaining <= 0) break;
    actual = await get(path, origin, 200, { ...options, timeout: Math.min(15_000, remaining) });
  }
  assert.equal(actual, digest, `Asset digest for ${path}`);
}

function verifyPublicAssets(revision, request, liveRetry) {
  const get = makeGet(request);
  const requiresSignIn = {
    type: /application\/json/, cache: /no-store/,
    async read(response, url) {
      const body = await response.json();
      assert.equal(body.code, 'unauthenticated', url);
      assert.deepEqual(Object.keys(body).sort(), ['code', 'message'], url);
    },
  };
  return Promise.all([
    get('/signin', trade, 200, {
      type: /text\/html/, cache: /no-store/,
      async read(response, url) {
        const html = await response.text();
        assert.ok(html.includes(`<meta name="sc-release" content="${revision}">`), 'Release marker on ' + url);
        assert.ok(html.includes(`<script src="${version(current, '/wholesale/signin.js')}" defer>`), 'Wholesale sign-in script on ' + url);
      },
    }),
    get('/signin', staff, 200, {
      type: /text\/html/, cache: /no-store/,
      async read(response, url) {
        const html = await response.text();
        assert.ok(html.includes(`<meta name="sc-release" content="${revision}">`), 'Release marker on ' + url);
        assert.ok(html.includes(`href="${pinnedAsset('/shared/workspace-theme.css')}"`), 'Staff sign-in stylesheet on ' + url);
      },
    }),
    ...[staff, admin, rota].map(origin => get('/', origin, 302, { location: '/signin', cache: /no-store/ })),
    get('/orders/', staff, 302, { location: '/signin?next=%2Forders%2F', cache: /no-store/ }),
    get('/api/staff-orders/orders', staff, 401, requiresSignIn),
    ...accountingReads.flatMap(path => [
      ...[admin, rota].map(origin => get(path, origin, 401, requiresSignIn)),
      ...[retail, trade].map(origin => get(path, origin, 404)),
    ]),
    ...[rota, retail, trade].flatMap(origin => [
      get(pinnedAsset(receiptsFeature), origin, 404),
      get(pinnedAsset(allocationFeature), origin, 404),
      get(pinnedAsset(quickbooksFeature), origin, 404),
      get(pinnedAsset(historyFeature), origin, 404),
      get(pinnedAsset(historyStylesheet), origin, 404),
      get(pinnedAsset(workspace), origin, 404),
      get(pinnedAsset(stylesheet), origin, 404),
    ]),
    ...assets.map(asset => verifyPublicAsset(request, asset, liveRetry)),
  ]);
}

async function verifyFixture(appRoot, revision) {
  verifyPins(revision);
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
    await verifyPublicAssets(revision, request);
    const get = makeGet(request);
    const staffPages = [
      [staff, '/', ['/diary/core.js', '/diary/start.js', '/diary/today.js', '/diary/workspace-refinements.css']],
      [staff, '/orders/', ['/orders/orders.css', '/orders/orders.js', '/shared/wholesale-preparation.css']],
      [rota, '/', ['/rota/rota.css', '/rota/rota.js', '/rota/leave.css']],
    ];
    await Promise.all(staffPages.map(([origin, path, pageAssets]) => get(path, origin, 200, {
      headers: { cookie: fixture.cookie }, type: /text\/html/, cache: /no-store/,
      async read(response, url) {
        const html = await response.text();
        assert.ok(html.includes(`<meta name="sc-release" content="${revision}">`), 'Release marker on ' + url);
        for (const asset of [...pageAssets, '/shared/workspace-theme.css']) {
          const attribute = asset.endsWith('.css') ? 'href' : 'src';
          assert.ok(html.includes(`${attribute}="${pinnedAsset(asset)}"`), 'Staff asset URL for ' + asset + ' on ' + url);
        }
      },
    })));
    await get('/', admin, 200, {
      headers: { cookie: fixture.cookie }, type: /text\/html/, cache: /no-store/,
      async read(response, url) {
        const html = await response.text();
        assert.ok(html.includes(`<meta name="sc-release" content="${revision}">`), 'Release marker on ' + url);
        assert.ok(html.includes(`<script type="application/x-sc-script" data-sc-module="SCAdminStarted" data-sc-required src="${pinnedAsset(startup)}"></script>`), 'Admin startup module URL on ' + url);
        for (const path of [workspace, feature, allocationFeature, receiptsFeature, quickbooksFeature, historyFeature]) {
          assert.ok(html.includes(`src="${pinnedAsset(path)}"`), 'Admin script URL for ' + path + ' on ' + url);
        }
        assert.ok(html.includes(`<link rel="stylesheet" href="${pinnedAsset(stylesheet)}">`), 'Payment Hub stylesheet URL on ' + url);
        for (const asset of [historyStylesheet, '/admin/workspace-team.css', '/shared/workspace-theme.css']) {
          assert.ok(html.includes(`href="${pinnedAsset(asset)}"`), 'Admin stylesheet URL for ' + asset + ' on ' + url);
        }
        assert.ok(html.includes(`href="${pinnedAsset('/admin/payroll-review.css')}"`), "Admin asset URL for /admin/payroll-review.css on " + url);
        assert.ok(html.includes(`src="${pinnedAsset('/shared/payroll-review.js')}"`), "Admin asset URL for /shared/payroll-review.js on " + url);
        assert.ok(html.includes(`src="${pinnedAsset('/admin/wholesale-tabs.js')}"`), "Admin asset URL for /admin/wholesale-tabs.js on " + url);
      },
    });
  } finally {
    await fixture.stop();
  }
  console.log('Verified host boundaries and exact assets linked by the local Payment Hub, Staff and Admin pages.');
}

export async function verifyLiveRelease(revision, request = fetch) {
  verifyPins(revision);
  await verifyPublicAssets(revision, request, {
    now: () => performance.now(), wait: pause, duration: 90_000, interval: 5_000,
  });
  console.log('Verified the live release marker, signed-out access boundaries, and current and retained Payment Hub, Staff and Admin assets for ' + revision);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [mode, root, sha] = process.argv.slice(2);
  if (mode === '--package') {
    await verifyAssetPackage(root, sha);
  } else if (mode === '--fixture') {
    await verifyFixture(root, sha);
  } else {
    await verifyLiveRelease(mode);
  }
}
