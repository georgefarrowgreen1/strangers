import assert from 'node:assert/strict';

const admin = 'https://admin.staffstrangerscoffee.com';
const consumer = 'https://preview.staffstrangerscoffee.com';
const checks = [
  [admin + '/admin/crm.js', 200],
  [admin + '/api/admin/crm/features', 401],
  [consumer + '/api/admin/crm/features', 404],
];
for (const [url, status] of checks) {
  const response = await fetch(url, {redirect:'manual', signal:AbortSignal.timeout(15000)});
  assert.equal(response.status, status, url);
  if (status === 200) {
    assert.match(response.headers.get('content-type') || '', /javascript/);
    const code = await response.text();
    assert.ok(code.includes('crm-switch-') && code.includes('CRM settings'), 'CRM settings controls in the production interface');
  } else {
    await response.body?.cancel();
  }
}
console.log('Production Admin CRM assets and access boundaries verified.');
