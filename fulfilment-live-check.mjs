import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const admin = 'https://admin.staffstrangerscoffee.com';
const staff = 'https://staffstrangerscoffee.com';
const consumer = 'https://preview.staffstrangerscoffee.com';
const read = (host, path) => fetch(host + path, {redirect:'manual', signal:AbortSignal.timeout(15000)});

const assets = [
  [admin, "/_releases/a0d82d9ff1219a372dc5/admin/admin.js", "344e5e321b3c0114bb802cd5eb12f9ba67281723b5e97479e3d82121dec43710"],
  [admin, "/_releases/a0d82d9ff1219a372dc5/admin/wholesale.js", "f543e24c30374033b5ea42b87ea8b1e5e96b197a5bd741ef13417511fc681282"],
  [staff, "/_releases/a0d82d9ff1219a372dc5/orders/orders.js", "dc8a70ab9193bddc73160b4ed243d551905c44d4e8a948cb172fe5ea1c1835dd"],
  [staff, "/_releases/c02beb5eb96a5b699f33/orders/orders.css", "64c70cc63ead32fb2e6244cc646ad1004c8ed6fdc1050dfba106ff043d037224"],
  [staff, "/_releases/a0d82d9ff1219a372dc5/shared/wholesale-preparation.js", "7c24ee51042e67d5fe81f717439a01685ddc2daa2353440c5129f87cf0e68875"],
  [admin, "/_releases/227becebcdae3cd8c90f/shared/wholesale-preparation.css", "3c18181da7882ee5a3900b177f3715dabdf0e3ae537e0b095514092bf0487680"],
];
for (const [host, path, expected] of assets) {
  const response = await read(host, path);
  assert.equal(response.status, 200, host + path);
  assert.match(response.headers.get('content-type') || '', path.endsWith('.js') ? /javascript/ : /text\/css/, path);
  assert.equal(createHash('sha256').update(new Uint8Array(await response.arrayBuffer())).digest('hex'), expected, path);
}
for (const [host,path,status] of [
  [staff,'/api/staff-orders/orders?view=queue&fulfilment=1&status=open',401],
  [admin,'/api/admin/wholesale/orders?workspace=1&fulfilment=1&status=attention',401],
  [staff,'/api/staff-orders/handover',401],
  [admin,'/api/admin/wholesale/handover',401],
  [consumer,'/api/staff-orders/orders?view=queue&fulfilment=1',404],
  [consumer,'/api/admin/wholesale/orders?workspace=1&fulfilment=1',404],
]) {
  const response = await read(host,path);
  assert.equal(response.status,status,host+path);
  await response.body?.cancel();
}
console.log('Both released workspaces and their private order and handover boundaries passed.');
