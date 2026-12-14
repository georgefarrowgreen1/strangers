import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { access, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const current = '2c835d08a2523a40ef53';
const retained = '609ded2f4b03ec2bcb91';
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
const retailAsset = file => '/consumer-preview/assets/' + file;
const reviewed = [
  { origin: retail, path: '/consumer-preview/assets/account-head.js',
    currentDigest: 'e396dfcd05da9ed0acc91400583db0188be681bc1485478cce79b6674158de91',
    retainedDigest: 'e396dfcd05da9ed0acc91400583db0188be681bc1485478cce79b6674158de91',
  },
  { origin: retail, path: '/consumer-preview/assets/account-page.js',
    currentDigest: '4765eea6a214454e93ffd93aef5fbe699b48e3c62661129c6c8777660c8ad77a',
    retainedDigest: '4765eea6a214454e93ffd93aef5fbe699b48e3c62661129c6c8777660c8ad77a',
  },
  { origin: retail, path: '/consumer-preview/assets/account-store.js',
    currentDigest: 'f832ff3747fb2ee5780e51adc6172f4ecc9cbb02c6519fb73206de3ad7b727fc',
    retainedDigest: 'f832ff3747fb2ee5780e51adc6172f4ecc9cbb02c6519fb73206de3ad7b727fc',
  },
  { origin: retail, path: '/consumer-preview/assets/account.css',
    currentDigest: '2cd29833b5bb44db700bdb9db8dc57acc499d91c3d155e19cb2b6713cdd41759',
    retainedDigest: '2cd29833b5bb44db700bdb9db8dc57acc499d91c3d155e19cb2b6713cdd41759',
  },
  { origin: retail, path: '/consumer-preview/assets/account.js',
    currentDigest: '28baa47c7df0c2a0e58c6a3e7870a31f7c8691cc3d675c3791eb576fb200fa9e',
    retainedDigest: '28baa47c7df0c2a0e58c6a3e7870a31f7c8691cc3d675c3791eb576fb200fa9e',
  },
  { origin: retail, path: '/consumer-preview/assets/app.js',
    currentDigest: '84ef7f2eb4f000fbae48415aa3c0a8a6772320b67515539b7531e8158344788d',
    retainedDigest: '84ef7f2eb4f000fbae48415aa3c0a8a6772320b67515539b7531e8158344788d',
  },
  { origin: retail, path: '/consumer-preview/assets/availability.js',
    currentDigest: '0a3976935347b39cb630a23491cc63aab2cd456810fe8fc208ce89b1b60b76dc',
    retainedDigest: '0a3976935347b39cb630a23491cc63aab2cd456810fe8fc208ce89b1b60b76dc',
  },
  { origin: retail, path: '/consumer-preview/assets/beta-orders.js',
    currentDigest: 'c7e1a68a5a61d6b103622a4320ede9536418b5676ccabbfc23683c0fdf31fee9',
    retainedDigest: 'c7e1a68a5a61d6b103622a4320ede9536418b5676ccabbfc23683c0fdf31fee9',
  },
  { origin: retail, path: '/consumer-preview/assets/checkout-motion.css',
    currentDigest: 'c63184dfe75c99ab65080f5b6a6c3e539ee7cd2edb848212880c22fb74ff2c3c',
    retainedDigest: 'c63184dfe75c99ab65080f5b6a6c3e539ee7cd2edb848212880c22fb74ff2c3c',
  },
  { origin: retail, path: '/consumer-preview/assets/checkout-motion.js',
    currentDigest: 'c809e0d66b14835785bf439bb55147f09aada235fd90101d323873faa39a3f9b',
    retainedDigest: 'c809e0d66b14835785bf439bb55147f09aada235fd90101d323873faa39a3f9b',
  },
  { origin: retail, path: '/consumer-preview/assets/checkout-page.js',
    currentDigest: '2d700264cefba1583557ff008504ba0bd4a5c7a57abfa37b7d7e9eb0bd827c2d',
    retainedDigest: '2d700264cefba1583557ff008504ba0bd4a5c7a57abfa37b7d7e9eb0bd827c2d',
  },
  { origin: retail, path: '/consumer-preview/assets/checkout.css',
    currentDigest: '1d41d856d35d79ae9d7fb5776425d7fc5e896b0403ff6c91af1ad1abdb994d99',
    retainedDigest: '1d41d856d35d79ae9d7fb5776425d7fc5e896b0403ff6c91af1ad1abdb994d99',
  },
  { origin: retail, path: '/consumer-preview/assets/checkout.js',
    currentDigest: 'aaa7165552014edd4ee388189a9cee399609ba90b86dad71135bc75922bc908b',
    retainedDigest: 'aaa7165552014edd4ee388189a9cee399609ba90b86dad71135bc75922bc908b',
  },
  { origin: retail, path: '/consumer-preview/assets/coffee-filters.js',
    currentDigest: '24480c0cdf1b0b3ec7691e505e77172356fcaafb1838b188bfd7712425f59bc8',
    retainedDigest: '24480c0cdf1b0b3ec7691e505e77172356fcaafb1838b188bfd7712425f59bc8',
  },
  { origin: retail, path: '/consumer-preview/assets/collection.js',
    currentDigest: '79de352485026d8e161b04ed80eed7648ff13a781fc9d1e0720e5bb1fa4b959b',
    retainedDigest: '79de352485026d8e161b04ed80eed7648ff13a781fc9d1e0720e5bb1fa4b959b',
  },
  { origin: retail, path: '/consumer-preview/assets/contact.js',
    currentDigest: '741e6a2004cc72aa5e02e1191fb71ea33e2ade28b33dcb8efd6a942bc7c8d932',
    retainedDigest: '741e6a2004cc72aa5e02e1191fb71ea33e2ade28b33dcb8efd6a942bc7c8d932',
  },
  { origin: retail, path: '/consumer-preview/assets/editor-inventory.js',
    currentDigest: '3f3324c48c9e801c0229c53e9b8b9eef38d94388968bd7ba2182bf68fdf9470d',
    retainedDigest: '8d943efc398e35866b82ea111f74382cad386078b5162fe8bdadd0ce12f19772',
  },
  { origin: retail, path: '/consumer-preview/assets/editor-layout.js',
    currentDigest: 'b33394aff18499bb94b4a70753eb888dd25d5073b6787aadf2873b0d39c958df',
    retainedDigest: 'b33394aff18499bb94b4a70753eb888dd25d5073b6787aadf2873b0d39c958df',
  },
  { origin: retail, path: '/consumer-preview/assets/editor-model.js',
    currentDigest: 'b0c89aec3d9cc036ec2ff77cec1e75c07844a8389b71c0e713a8c8b7d80c1ce2',
    retainedDigest: 'b0c89aec3d9cc036ec2ff77cec1e75c07844a8389b71c0e713a8c8b7d80c1ce2',
  },
  { origin: retail, path: '/consumer-preview/assets/editor-photo-url.js',
    currentDigest: '3e48b731edf58ca1241546462da08845cc1239d869ae113714bc07d6f721898e',
    retainedDigest: '3e48b731edf58ca1241546462da08845cc1239d869ae113714bc07d6f721898e',
  },
  { origin: retail, path: '/consumer-preview/assets/editor-presentation.js',
    currentDigest: '3e2cf9c850edc2d297ae00104e14927cc89cc4b517f23fc86db150d477b0faac',
    retainedDigest: '3e2cf9c850edc2d297ae00104e14927cc89cc4b517f23fc86db150d477b0faac',
  },
  { origin: retail, path: '/consumer-preview/assets/editor-render.css',
    currentDigest: 'e6fd7dd93206bd5ab95054c808516f683a4eba1d2c2cd85a72d871fd697f42e7',
    retainedDigest: 'e6fd7dd93206bd5ab95054c808516f683a4eba1d2c2cd85a72d871fd697f42e7',
  },
  { origin: retail, path: '/consumer-preview/assets/editor-render.js',
    currentDigest: '8ff7642f70f2a58a46920e9664ea70eff982ce745773e1530381a95e24d49653',
    retainedDigest: '8ff7642f70f2a58a46920e9664ea70eff982ce745773e1530381a95e24d49653',
  },
  { origin: retail, path: '/consumer-preview/assets/editor-seo.js',
    currentDigest: 'eff46faa0c27b2109c6be6b77040bc2915a035166d4a257764566dbb21f197d5',
    retainedDigest: 'eff46faa0c27b2109c6be6b77040bc2915a035166d4a257764566dbb21f197d5',
  },
  { origin: retail, path: '/consumer-preview/assets/editor-shop-widgets.js',
    currentDigest: 'f83c2668c8c0dda221eff6afd19ad189eb56c6e06c4a499a619edfb9d9f11136',
    retainedDigest: 'f83c2668c8c0dda221eff6afd19ad189eb56c6e06c4a499a619edfb9d9f11136',
  },
  { origin: retail, path: '/consumer-preview/assets/editor-text.js',
    currentDigest: '581b9d1fb75e5c72eb9420e433902f4511e213013e4b80619fab0c2c2992a5b0',
    retainedDigest: '581b9d1fb75e5c72eb9420e433902f4511e213013e4b80619fab0c2c2992a5b0',
  },
  { origin: retail, path: '/consumer-preview/assets/editorial.css',
    currentDigest: 'd94fe859f6656ce5342b35a3615d8856bf91d79f4ceff82a5df9e4b04b2ec927',
    retainedDigest: '08fe8ba32ea321419886959dc58ed690172cab1672458619fa31a35cfe2e7bdd',
  },
  { origin: retail, path: '/consumer-preview/assets/finder.js',
    currentDigest: '7e0de8876072d4344880b08affe950bb76fa8c2ad9be0717f38f04e6cabe7b2f',
    retainedDigest: '203b51fce64a0f597ec5f02ad39138adf2107d940d8c97ea95cf381819cfe04a',
  },
  { origin: retail, path: '/consumer-preview/assets/home.css',
    currentDigest: '3bedaa8768ed4b7da358976814f18ba5cbe61e944f4e8988357a770e59ab347a',
    retainedDigest: '3bedaa8768ed4b7da358976814f18ba5cbe61e944f4e8988357a770e59ab347a',
  },
  { origin: retail, path: '/consumer-preview/assets/home.js',
    currentDigest: 'b8f6f193a9c4a975f31c69a71593d47b20e0e76c4c0db9d794be2dcde7d4a532',
    retainedDigest: 'b8f6f193a9c4a975f31c69a71593d47b20e0e76c4c0db9d794be2dcde7d4a532',
  },
  { origin: retail, path: '/consumer-preview/assets/html.js',
    currentDigest: '10285239af1f117dee8edaf73cb105817282c3e297c5921fd2fd533d890b25d0',
    retainedDigest: '10285239af1f117dee8edaf73cb105817282c3e297c5921fd2fd533d890b25d0',
  },
  { origin: retail, path: '/consumer-preview/assets/norwich-city.js',
    currentDigest: '0784be81d28cf543d90746774773781adf88bf5b6a9870e7b2fc79f6fde4f165',
    retainedDigest: 'abcdb87661ee7cf9b7815ada4b4f7046adc6bff116af325f6039b9bdb1b10ec9',
  },
  { origin: retail, path: '/consumer-preview/assets/norwich-home.css',
    currentDigest: '249f7a803b58d5892f7960701b414016fea78dcad4745ae19a9fdfbfc0307475',
    retainedDigest: 'd5a98e19ff0d185b30268065b434609655b6789992cbfd6c0e3be365ea2156f6',
  },
  { origin: retail, path: '/consumer-preview/assets/norwich-home.js',
    currentDigest: '9b86ca65f879ee33a7599a8586d9c752200382e27690865b1f49cebb99d02843',
    retainedDigest: '3829f86bed6261aca421671e5b2b45554a2215ec7e6efa4cf50509b0c67c34e2',
  },
  { origin: retail, path: '/consumer-preview/assets/norwich-pages.css',
    currentDigest: '27c251582f84d8f88e9b9191ff3576e2dc487454552d457d0ced7288ab4d1e6b',
    retainedDigest: 'd0e36ab284cb7cb7b5854f55e4d594e301a6969db12a7efad580004029617be4',
  },
  { origin: retail, path: '/consumer-preview/assets/norwich-pages.js',
    currentDigest: 'feb3ae6183df2e5c9dd4fb261aa34fa6617df3d9621db56938cfccb046f5901f',
    retainedDigest: '8f1bcdbbcd8c03d801895860147843b7c8cdb61b3ee5ce74f60f8c2410caca61',
  },
  { origin: retail, path: '/consumer-preview/assets/norwich-shop.css',
    currentDigest: '8b59b34cf75267cf900e7f15825b6c1de080a5d17792f5b2852055f2198459b4',
    retainedDigest: 'c274051212a3a0c2c919cd8ef989314d21fd45a004900209fb6c2e64bc1ac90e',
  },
  { origin: retail, path: '/consumer-preview/assets/norwich-shop.js',
    currentDigest: '8b88b222c0faaa460daa686c647fca55bd372cec0374b70a7df0e49bb9c3327e',
    retainedDigest: '43b2089226955faf2af0ba2f6fd270215b28d55148acb699e5162128fc0d3c62',
  },
  { origin: retail, path: '/consumer-preview/assets/norwich.css',
    currentDigest: '55804cfd20b41e7b591184103282330a4632a6a58a9466204fb35efd83dbd823',
    retainedDigest: '55804cfd20b41e7b591184103282330a4632a6a58a9466204fb35efd83dbd823',
  },
  { origin: retail, path: '/consumer-preview/assets/order-confirmation.css',
    currentDigest: '60a039b3423f9ccd78105615d053fe219bfea895e7540c7461e7f57344ed00db',
    retainedDigest: '60a039b3423f9ccd78105615d053fe219bfea895e7540c7461e7f57344ed00db',
  },
  { origin: retail, path: '/consumer-preview/assets/order-confirmation.js',
    currentDigest: '819d1e031e3d0c563cc29b82b4a96b36412fe295c1a935121d0b3e8079971967',
    retainedDigest: '819d1e031e3d0c563cc29b82b4a96b36412fe295c1a935121d0b3e8079971967',
  },
  { origin: retail, path: '/consumer-preview/assets/pages.css',
    currentDigest: 'a46745e416af7fbf9e5c20a9ea87e0457ab9aa93cd3c61fedde396e29d80c9ce',
    retainedDigest: 'a46745e416af7fbf9e5c20a9ea87e0457ab9aa93cd3c61fedde396e29d80c9ce',
  },
  { origin: retail, path: '/consumer-preview/assets/product-content.js',
    currentDigest: '3c12c2867e067cae696842c91507758ea4eb8d44de563465d2ec1779e5405999',
    retainedDigest: '3c12c2867e067cae696842c91507758ea4eb8d44de563465d2ec1779e5405999',
  },
  { origin: retail, path: '/consumer-preview/assets/product-page.css',
    currentDigest: 'a8bd34d06d4ea9a770cf638fd9b91bf3674904e2fa3061617f7a688033dc9f7f',
    retainedDigest: '445bda9da455a1cdb5ceec1c341d47d76dfcd690e3e4bd426b77ad1c1ebcce65',
  },
  { origin: retail, path: '/consumer-preview/assets/product-page.js',
    currentDigest: 'f4acb4252905e2a608225234dadfe452816854d2296393b77228133ea7b195a0',
    retainedDigest: '27f5ce39aabcf7c4d551dab3331c8f2acd8bfe635e8d4dc19700d63ce12976ee',
  },
  { origin: retail, path: '/consumer-preview/assets/product-paths.js',
    currentDigest: 'b7c5a4acbcfd36fd5ddaba6c8d6906057e4be6be7c96f4d565c1d1a7c80ee7d0',
    retainedDigest: 'b7c5a4acbcfd36fd5ddaba6c8d6906057e4be6be7c96f4d565c1d1a7c80ee7d0',
  },
  { origin: retail, path: '/consumer-preview/assets/products-additions.js',
    currentDigest: 'dcc5f1aeea54afcfc0c875d835c3c903d1ae09851903dd65960c6d591b05a4f6',
    retainedDigest: 'dcc5f1aeea54afcfc0c875d835c3c903d1ae09851903dd65960c6d591b05a4f6',
  },
  { origin: retail, path: '/consumer-preview/assets/products.js',
    currentDigest: 'b081f878845b2cd6997b8de2631b6fa74b490518187204778486db8dab9fee80',
    retainedDigest: 'b081f878845b2cd6997b8de2631b6fa74b490518187204778486db8dab9fee80',
  },
  { origin: retail, path: '/consumer-preview/assets/receipt.css',
    currentDigest: 'f5d19ba9dc505743e7a941d10d7f0a6feaf377f9dea40c9471d7f13319a29a91',
    retainedDigest: 'f5d19ba9dc505743e7a941d10d7f0a6feaf377f9dea40c9471d7f13319a29a91',
  },
  { origin: retail, path: '/consumer-preview/assets/receipt.js',
    currentDigest: '5422bb3417ec6027f82305980899da69f845c90494c5d23f26a7aabb9786cacf',
    retainedDigest: '5422bb3417ec6027f82305980899da69f845c90494c5d23f26a7aabb9786cacf',
  },
  { origin: retail, path: '/consumer-preview/assets/shop-preferences.js',
    currentDigest: 'c5660f954f1492a4a274102e62271966b99b56396160cda0ed2e6da3fc0e7b7b',
    retainedDigest: 'c5660f954f1492a4a274102e62271966b99b56396160cda0ed2e6da3fc0e7b7b',
  },
  { origin: retail, path: '/consumer-preview/assets/shop.css',
    currentDigest: '51c5f75f819811abb3a078eeef20db0afc12fbe293d148cf36c55fc9645fac9d',
    retainedDigest: '51c5f75f819811abb3a078eeef20db0afc12fbe293d148cf36c55fc9645fac9d',
  },
  { origin: retail, path: '/consumer-preview/assets/store.js',
    currentDigest: '1b2621067e30e06788d5b3a94e72977ffa97577a7c38f3e360791d96de09e3b9',
    retainedDigest: '1b2621067e30e06788d5b3a94e72977ffa97577a7c38f3e360791d96de09e3b9',
  },
  { origin: retail, path: '/consumer-preview/assets/storefront-head.js',
    currentDigest: '5ddb62bcb52cc89ee2df7cafee84c28c1dcd11fd0306c51bd37cb6c45f26c787',
    retainedDigest: 'ddf5249b22f73dbd44dabc99861575d15701be1629949cae79693acdbd61c51d',
  },
  { origin: retail, path: '/consumer-preview/assets/storefront-navigation.css',
    currentDigest: '80818ceb644331f8f0605d4c947d094f7a12dcc990bcc1b410a5ba53f239fbb4',
    retainedDigest: 'df7a850533503e548752be0afcd0caaa57834812a988b9de48f6cf02e459a13f',
  },
  { origin: retail, path: '/consumer-preview/assets/storefront-views.js',
    currentDigest: '2615bffa275c076afa6b6d8a54aa82db5440fb98456298051e9edacd86e161c0',
    retainedDigest: '2615bffa275c076afa6b6d8a54aa82db5440fb98456298051e9edacd86e161c0',
  },
  { origin: retail, path: '/consumer-preview/assets/style.css',
    currentDigest: '61820860e01e4dd7519bd49b155edc70d4f7499d745ee4020e32dfa0ce0524af',
    retainedDigest: '61820860e01e4dd7519bd49b155edc70d4f7499d745ee4020e32dfa0ce0524af',
  },
  { origin: retail, path: '/consumer-preview/assets/support.css',
    currentDigest: '126d7b74137b85f378dbc1caf69d70e24b6c1c98e2d3b8e41a331907f5f586c4',
    retainedDigest: '126d7b74137b85f378dbc1caf69d70e24b6c1c98e2d3b8e41a331907f5f586c4',
  },
  { origin: rota, path: '/rota/move-impact.js',
    currentDigest: 'a100ada619502ad3b04659b1fa4dbe95daec2a96c38ad3c16a64ac71229adf0f',
    retainedDigest: 'a100ada619502ad3b04659b1fa4dbe95daec2a96c38ad3c16a64ac71229adf0f',
  },
  { origin: rota, path: '/rota/prepare-week.js',
    currentDigest: '39b0783827b72452e9d3da1610314c0ab6386ff45a13b6aea0e18ea4c6aaf055',
    retainedDigest: '39b0783827b72452e9d3da1610314c0ab6386ff45a13b6aea0e18ea4c6aaf055',
  },
  { origin: rota, path: '/rota/staffing.js',
    currentDigest: '8d7e0f31fb766e8a8db96f8cef91a77d737a40c5e7d0a48c986d5794b099f70e',
    retainedDigest: '8d7e0f31fb766e8a8db96f8cef91a77d737a40c5e7d0a48c986d5794b099f70e',
  },
  { origin: admin, path: '/admin/admin.js',
    currentLink: '52518a77a8fa7b23cfc0',
    currentDigest: '0cdd821db0953dbb05919ba07b6e41b5c69ec4b18b320e2d040c043e06cc1294',
    retainedLink: '52518a77a8fa7b23cfc0',
    retainedDigest: '0cdd821db0953dbb05919ba07b6e41b5c69ec4b18b320e2d040c043e06cc1294',
  },
  { origin: admin, path: '/admin/wholesale.js',
    currentDigest: 'ac5a7a4a05dfe2d01a3eeec9539daecbe09267d47678508349e06f3323651508',
    retainedDigest: 'ac5a7a4a05dfe2d01a3eeec9539daecbe09267d47678508349e06f3323651508',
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
    currentLink: 'a7dc723585c34f5139fc',
    currentDigest: '8c37a18a35a871de7d0b9e993524f7219de5345f544f9835e2fa861bbb3825ad',
    retainedLink: 'a7dc723585c34f5139fc',
    retainedDigest: '8c37a18a35a871de7d0b9e993524f7219de5345f544f9835e2fa861bbb3825ad',
  },
  { origin: admin, path: '/admin/payment-hub-receipts.js',
    currentDigest: 'b62d81a26d6f9abc82d96fb1b6a73a2a0b43158b7a16b9abf85ddf504edbc117',
    retainedDigest: 'b62d81a26d6f9abc82d96fb1b6a73a2a0b43158b7a16b9abf85ddf504edbc117',
  },
  { origin: admin, path: '/admin/quickbooks.js',
    currentDigest: 'ff3f59faf2137e6dbe55efa124b82d92e486befcf2c1907950da03d68b439aa8',
    retainedDigest: 'ff3f59faf2137e6dbe55efa124b82d92e486befcf2c1907950da03d68b439aa8',
  },
  { origin: admin, path: '/admin/quickbooks-history.js',
    currentDigest: '54309bba4fd4f177375780e5309280b7e6a73ab5df03ed415d0c60a1d0181fd0',
    retainedDigest: '54309bba4fd4f177375780e5309280b7e6a73ab5df03ed415d0c60a1d0181fd0',
  },
  { origin: admin, path: '/admin/quickbooks-history.css',
    currentLink: '911dd16a904f5b215e2e',
    currentDigest: 'b679356cac017d49f6c2f528dc01876a0f2f91ab1f8aada6a835e6c52c2000d7',
    retainedLink: '911dd16a904f5b215e2e',
    retainedDigest: 'b679356cac017d49f6c2f528dc01876a0f2f91ab1f8aada6a835e6c52c2000d7',
  },
  { origin: admin, path: '/admin/payroll-review.css',
    currentLink: 'f88231087642b37fd7cf',
    currentDigest: '13fb2429b9bd1d6f6c7ac52d87eb748688a95df3da9cf91f3a856e0f237f5a0d',
    retainedLink: 'f88231087642b37fd7cf',
    retainedDigest: '13fb2429b9bd1d6f6c7ac52d87eb748688a95df3da9cf91f3a856e0f237f5a0d',
  },
  { origin: admin, path: '/admin/wholesale-insights.css',
    currentLink: 'aef502f31058b87a2236',
    currentDigest: '807b2b771a2905d253dc00dfd23d03fbba974373cff75a74b396434abead3c7e',
    retainedLink: 'aef502f31058b87a2236',
    retainedDigest: '807b2b771a2905d253dc00dfd23d03fbba974373cff75a74b396434abead3c7e',
  },
  { origin: admin, path: '/admin/wholesale-insights.js',
    currentDigest: '262147e00414f886a77ed10c97b34de14cd4fff7a571d50bc39b8beaedf5f623',
    currentRawDigest: 'd25c8db61cf69853d21d19db3fdf444422b59c4ef4c8aacac5902282143cb56c',
    retainedDigest: 'b1399b031c915cd86adf33c99825cbe26e85fdf0266089527e65446c88f18075',
    retainedRawDigest: 'd25c8db61cf69853d21d19db3fdf444422b59c4ef4c8aacac5902282143cb56c',
  },
  { origin: admin, path: '/admin/wholesale-tabs.css',
    currentLink: '7b2ddc100fb00622ee24',
    currentDigest: '1618bef7e632d21a547aecf5d7168a015d8446e7c3c55814fc16cd279d9dec73',
    retainedLink: '7b2ddc100fb00622ee24',
    retainedDigest: '1618bef7e632d21a547aecf5d7168a015d8446e7c3c55814fc16cd279d9dec73',
  },
  { origin: admin, path: '/admin/wholesale-tabs.js',
    currentDigest: 'a9016857700ea5bdc8f6ddd198ac2199d25ada9bf4fc0a5d8a186c9fa32a1e25',
    retainedDigest: 'a9016857700ea5bdc8f6ddd198ac2199d25ada9bf4fc0a5d8a186c9fa32a1e25',
  },
  { origin: admin, path: '/shared/payroll-review.js',
    currentDigest: 'b824dd34878be60e9df354685045fa51438496645446bed67402eaafcdcbf6fd',
    retainedDigest: 'b824dd34878be60e9df354685045fa51438496645446bed67402eaafcdcbf6fd',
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
    currentLink: '4f8f7caf8f6f937e5b35',
    currentDigest: '1051f65a8df0052426c86ff087a7ab62a0803c4b8b6eaa52dd04de3b1393c997',
    retainedLink: '4f8f7caf8f6f937e5b35',
    retainedDigest: '1051f65a8df0052426c86ff087a7ab62a0803c4b8b6eaa52dd04de3b1393c997',
  },
  { origin: admin, path: '/admin/consumer-collection.js',
    currentDigest: 'f888ec2bf56dcbacb6a321b36861433d1fe088a5b8d9d2c61b219f430da766d0',
    retainedDigest: 'f888ec2bf56dcbacb6a321b36861433d1fe088a5b8d9d2c61b219f430da766d0',
  },
  { origin: admin, path: '/admin/consumer.js',
    currentDigest: 'f43f28fe3509b69c1c21c7086286accb593030f8528f411d9b79b38e08b4a4d4',
    retainedDigest: 'f43f28fe3509b69c1c21c7086286accb593030f8528f411d9b79b38e08b4a4d4',
  },
  { origin: admin, path: '/admin/sickness.js',
    currentDigest: '5513bef8d79bcc0275f6f0ca266a74f1f2c01c211368ed2bb90ae21aec53de0c',
    retainedDigest: '5513bef8d79bcc0275f6f0ca266a74f1f2c01c211368ed2bb90ae21aec53de0c',
  },
  { origin: admin, path: '/admin/sickness.css',
    currentLink: '04a59162127e53cb83d4',
    currentDigest: 'dd5def1418c6c7ce1d2a7a72f7d17e84ac82cb737dc92f0211858570110cee9e',
    retainedLink: '04a59162127e53cb83d4',
    retainedDigest: 'dd5def1418c6c7ce1d2a7a72f7d17e84ac82cb737dc92f0211858570110cee9e',
  },
  { origin: admin, path: '/admin/wholesale-shipping.js',
    currentDigest: 'c5f50b23d6787eff3708afc281cc1a386bb6cf1f9444d7704de18e7c91e287d0',
    retainedDigest: 'c5f50b23d6787eff3708afc281cc1a386bb6cf1f9444d7704de18e7c91e287d0',
  },
  { origin: admin, path: '/admin/wholesale-workspace.css',
    currentLink: '5324b9fac25ef2dd0249',
    currentDigest: '29402368c8aba8ea0ff5f13154f1edb9e79d894aa5a5bd6a23c2a0ed1755dc60',
    retainedLink: '5324b9fac25ef2dd0249',
    retainedDigest: '29402368c8aba8ea0ff5f13154f1edb9e79d894aa5a5bd6a23c2a0ed1755dc60',
  },
  { origin: admin, path: '/admin/workspace-team.css',
    currentLink: '4dae52c09bd547af5b57',
    currentDigest: '55a885e8c77a88133d1e985640e9c3d0f768680644ab4d5eaf9a51f026c6a4b9',
    retainedLink: '4dae52c09bd547af5b57',
    retainedDigest: '55a885e8c77a88133d1e985640e9c3d0f768680644ab4d5eaf9a51f026c6a4b9',
  },
  { origin: admin, path: '/shared/workspace-theme.css',
    currentLink: '20d63cf32f78a19ac25e',
    currentDigest: '0aef28aa3e819687ee8d147914b6bcf5379f10f7ffcccf84079de794ea916587',
    retainedLink: '20d63cf32f78a19ac25e',
    retainedDigest: '0aef28aa3e819687ee8d147914b6bcf5379f10f7ffcccf84079de794ea916587',
  },
  { origin: staff, path: '/diary/core.js',
    currentLink: '68a7beb9ecdb0566f8bc',
    currentDigest: '7128736c3abe8546851ddf58417bb2d7125cfdc2663410f3566aacd3d86d5e31',
    retainedLink: '68a7beb9ecdb0566f8bc',
    retainedDigest: '7128736c3abe8546851ddf58417bb2d7125cfdc2663410f3566aacd3d86d5e31',
  },
  { origin: staff, path: '/diary/setup.js',
    currentDigest: 'dd139a320146d1fb95476946051d672cf6107ad233e471a9c3e418b4215098a1',
    retainedDigest: 'dd139a320146d1fb95476946051d672cf6107ad233e471a9c3e418b4215098a1',
  },
  { origin: staff, path: '/diary/start.js',
    currentDigest: '52ed877415cb9aea7bcab976ef3cbbc3580c944c1966a672143266ad56861aaa',
    retainedDigest: '52ed877415cb9aea7bcab976ef3cbbc3580c944c1966a672143266ad56861aaa',
  },
  { origin: staff, path: '/diary/today.js',
    currentLink: 'd046cca82faccc97a632',
    currentDigest: 'df3c691eba29c8940c5b48113e815f4eba22c40999f51a46b056a68c0e9af844',
    retainedLink: 'd046cca82faccc97a632',
    retainedDigest: 'df3c691eba29c8940c5b48113e815f4eba22c40999f51a46b056a68c0e9af844',
  },
  { origin: staff, path: '/diary/week.js',
    currentDigest: 'dcd7565cbc0e1d0682b713445fac8aac46db69a5a3fee3b039552e4b70b3404a',
    retainedDigest: 'dcd7565cbc0e1d0682b713445fac8aac46db69a5a3fee3b039552e4b70b3404a',
  },
  { origin: staff, path: '/diary/workspace-refinements.css',
    currentLink: '48df6ece0a155456960e',
    currentDigest: '309c07e1779b7ec507606d820c212162da99a89b340e5a38fcbfe46087e20bae',
    retainedLink: '48df6ece0a155456960e',
    retainedDigest: '309c07e1779b7ec507606d820c212162da99a89b340e5a38fcbfe46087e20bae',
  },
  { origin: staff, path: '/orders/orders.js',
    currentLink: 'e06bacd05c9d07796a3f',
    currentDigest: 'b153f8cd7dce3d04e014333dc9acc88b9b1e8612d7971f3956421b271c0f94e4',
    retainedLink: 'e06bacd05c9d07796a3f',
    retainedDigest: 'b153f8cd7dce3d04e014333dc9acc88b9b1e8612d7971f3956421b271c0f94e4',
  },
  { origin: staff, path: '/orders/orders.css',
    currentLink: 'd6f83cbe79e94763d98c',
    currentDigest: '94e1460a044c2299931c9e902e14bba11d117fb500010ffdd092498bc52d5c06',
    retainedLink: 'd6f83cbe79e94763d98c',
    retainedDigest: '94e1460a044c2299931c9e902e14bba11d117fb500010ffdd092498bc52d5c06',
  },
  { origin: staff, path: '/shared/wholesale-preparation.css',
    currentLink: '540df0991947ee6d4030',
    currentDigest: '50a4b0d7963f72230185b8a79fbe8dddba1b25bb8682275bd80f018a437dc01a',
    retainedLink: '540df0991947ee6d4030',
    retainedDigest: '50a4b0d7963f72230185b8a79fbe8dddba1b25bb8682275bd80f018a437dc01a',
  },
  { origin: rota, path: '/rota/rota.js',
    currentDigest: '3653a6db724a07fe06e2ec55f993c0177a2ee42fa1a4ebceb51484c2e8a3a56d',
    retainedDigest: '3653a6db724a07fe06e2ec55f993c0177a2ee42fa1a4ebceb51484c2e8a3a56d',
  },
  { origin: rota, path: '/rota/rota.css',
    currentLink: '582b613d415f872bfdf2',
    currentDigest: 'a5bc9aade67e7f5a77c4b958b910b353afe8308c7e2d04c1645ae461b492f6a8',
    retainedLink: '582b613d415f872bfdf2',
    retainedDigest: 'a5bc9aade67e7f5a77c4b958b910b353afe8308c7e2d04c1645ae461b492f6a8',
  },
  { origin: rota, path: '/rota/leave.css',
    currentLink: 'de6bfb96075df32a701d',
    currentDigest: 'a484f93b23567bc82483adf43cea0805e8576445301a17137cfaee65fd16aa2f',
    retainedLink: 'de6bfb96075df32a701d',
    retainedDigest: 'a484f93b23567bc82483adf43cea0805e8576445301a17137cfaee65fd16aa2f',
  },
  { origin: staff, path: '/diary/shell.js',
    currentLink: '96ed76348efe632c562f',
    currentDigest: 'de6e34bb12a72f5b603f93c60947d13d38950d54114c3ae5f9ed425cf2f3260c',
    retainedLink: '96ed76348efe632c562f',
    retainedDigest: 'de6e34bb12a72f5b603f93c60947d13d38950d54114c3ae5f9ed425cf2f3260c',
  },
  { origin: staff, path: '/orders/account.css',
    currentLink: '4f96f4e464d7d5c58010',
    currentDigest: 'd72036bf3a240bb36a6bb5e569f0eed9f54c7db436762bd3082a190f4c400325',
    retainedLink: '4f96f4e464d7d5c58010',
    retainedDigest: 'd72036bf3a240bb36a6bb5e569f0eed9f54c7db436762bd3082a190f4c400325',
  },
  { origin: staff, path: '/shared/staff-navigation.css',
    currentLink: '872774bb4fff6f9e3313',
    currentDigest: '1021f425a0e801f15b78f0917e48bde52bedee311782254d3c6f1940d59c608c',
    retainedLink: '872774bb4fff6f9e3313',
    retainedDigest: '1021f425a0e801f15b78f0917e48bde52bedee311782254d3c6f1940d59c608c',
  },
  { origin: staff, path: '/shared/staff-navigation.js',
    currentLink: 'c0bd646084ec587155b2',
    currentDigest: '77c888ec2951d0e4b22f0e4ea2e604866b456e420500b5dc94ebca57b98e492c',
    retainedLink: 'c0bd646084ec587155b2',
    retainedDigest: '77c888ec2951d0e4b22f0e4ea2e604866b456e420500b5dc94ebca57b98e492c',
  },
  { origin: staff, path: '/shared/workspace-theme.css',
    currentLink: '20d63cf32f78a19ac25e',
    currentDigest: '0aef28aa3e819687ee8d147914b6bcf5379f10f7ffcccf84079de794ea916587',
    retainedLink: '20d63cf32f78a19ac25e',
    retainedDigest: '0aef28aa3e819687ee8d147914b6bcf5379f10f7ffcccf84079de794ea916587',
  },
  { origin: rota, path: '/rota/planner.css',
    currentLink: '08881cf7d62961b591c0',
    currentDigest: 'dde042f4ea2acfee65b996e742526f8975a555abe852cd0350ada4f29ee9e2ed',
    retainedLink: '08881cf7d62961b591c0',
    retainedDigest: 'dde042f4ea2acfee65b996e742526f8975a555abe852cd0350ada4f29ee9e2ed',
  },
  { origin: rota, path: '/rota/planner.js',
    currentDigest: 'fe2fcea0f3fd84953c8cc3ff7648e0ee6a7acd25fedb97ed6c7f9d765b6904e1',
    retainedDigest: 'fe2fcea0f3fd84953c8cc3ff7648e0ee6a7acd25fedb97ed6c7f9d765b6904e1',
  },
  { origin: rota, path: '/rota/leave.js',
    currentDigest: '92d49e6d3a7a0a436dba7bd4dd0cd001995f6276555f176f3c3f34dda9a2dbfe',
    retainedDigest: '92d49e6d3a7a0a436dba7bd4dd0cd001995f6276555f176f3c3f34dda9a2dbfe',
  },
  { origin: rota, path: '/rota/sickness.css',
    currentLink: '1b8c93ff89ec7db5561e',
    currentDigest: '8b8d6c432324551814332df3398b0ebc2d3d2dd5749d2bb11ab5582f32c54b6b',
    retainedLink: '1b8c93ff89ec7db5561e',
    retainedDigest: '8b8d6c432324551814332df3398b0ebc2d3d2dd5749d2bb11ab5582f32c54b6b',
  },
  { origin: admin, path: '/admin/overview.css',
    currentLink: '7419a199bc3d3bc06bff',
    currentDigest: 'd162d0606363b5cc2ed517e536b47cf2104dd5b58604a3938bd7f13d8db6e5f8',
    retainedLink: '7419a199bc3d3bc06bff',
    retainedDigest: 'd162d0606363b5cc2ed517e536b47cf2104dd5b58604a3938bd7f13d8db6e5f8',
  },
  { origin: admin, path: '/admin/overview.js',
    currentDigest: '01f1e27c8a1705af35b66eb0a243beae36b2b5d36c36121ef810cc784f0f2cfb',
    retainedDigest: '01f1e27c8a1705af35b66eb0a243beae36b2b5d36c36121ef810cc784f0f2cfb',
  },
  { origin: admin, path: '/admin/settings.css',
    currentLink: '895b32fc43031e4739ea',
    currentDigest: '8cca7101a16722f81b4c2fd1b0330336a492a5242ce8f6dc0f6f822385bd9419',
    retainedLink: '895b32fc43031e4739ea',
    retainedDigest: '8cca7101a16722f81b4c2fd1b0330336a492a5242ce8f6dc0f6f822385bd9419',
  },
  { origin: admin, path: '/admin/settings.js',
    currentDigest: 'c7b00f3cca13d95d0872bd37087f9f43a4a11a354cf5d79bfa34c73c784ce286',
    retainedDigest: 'c7b00f3cca13d95d0872bd37087f9f43a4a11a354cf5d79bfa34c73c784ce286',
  },
  { origin: admin, path: '/admin/consumer-editor.js',
    currentDigest: '0e9cc487bbf8cdeb2550aec69378e6a8e3ddcb3d3918daeb073fd5fec1b7208b',
    retainedDigest: '0e9cc487bbf8cdeb2550aec69378e6a8e3ddcb3d3918daeb073fd5fec1b7208b',
  },
  { origin: admin, path: '/admin/royal-mail-checks.js',
    currentDigest: '458efe5760ab5fc43ee96056bb4e5a0330ea6b512e36ddd22e84c957b2b35fd0',
    currentRawDigest: 'a42d79957f39e00e1c3292bf335c94356cd4f193c0c2f258dc3b9b1869924bc2',
    retainedDigest: 'cec7369ff3bbb6e6c1258ef4a02ed26faac247af338c910d10f285686aec54b8',
    retainedRawDigest: 'a42d79957f39e00e1c3292bf335c94356cd4f193c0c2f258dc3b9b1869924bc2',
  },
  { origin: staff, path: '/claude-shim.js',
    currentLink: '938333294423bd68f62e',
    currentDigest: '19d6ed438376bb30773a0713cd2e2b3244613494d988279fc19136419fbc6439',
    retainedLink: '938333294423bd68f62e',
    retainedDigest: '19d6ed438376bb30773a0713cd2e2b3244613494d988279fc19136419fbc6439',
  },
  { origin: trade, path: '/wholesale/wholesale.js',
    currentDigest: 'bcd1d9bceefeb6aa51d7795d63cde8d9a36f98aaa6e5ee7bf84a2c0d46b4870e',
    retainedDigest: 'bcd1d9bceefeb6aa51d7795d63cde8d9a36f98aaa6e5ee7bf84a2c0d46b4870e',
  },
  { origin: retail, path: '/consumer-preview/assets/brew-photo-motion.css',
    currentDigest: '10902de233b74ccd89ac2955c13a37fec7efa77b54802d5690455149d6f35ea8',
  },
  { origin: retail, path: '/consumer-preview/assets/brew-photo-motion.js',
    currentDigest: 'bcf73e3eb0a8ac575697a296444efd4aea10b5fe8a9eb68bba1e0be911965348',
  },
];
const updatedRetailPages = [
  { route: '/', digest: 'd56d416c3cf47f2270f42da99a61ce42895a817c44a244e36def7ea3bb6d8c40', markers: [] },
  { route: '/about/', digest: '8dae53e1c4697dacd801d3e126b461486a63ba92f207365a808b034b7bc3f8d2', markers: ["data-editorial-scene=\"roastery\"", "data-editorial-scene=\"dove\""] },
  { route: '/brewguides/', digest: '6c90b21476c9d8b5239337d67b864f01feadd72c431b7b1c1f85bd03a44b424c', markers: ["data-editorial-scene=\"espresso\""] },
  { route: '/contact/', digest: '4cbc39089f1c4e5062c8502c267306cdb79d8d5fa73939d2177116c3749d0178', markers: ["data-editorial-scene=\"pottergate\""] },
  { route: '/location/', digest: 'e8903ba0077c8d327b414a83770fbb429d6fa00668e33dd0ea6c54dc8a9b71a9', markers: ["data-editorial-scene=\"dove\"", "data-editorial-scene=\"pottergate\"", "data-editorial-scene=\"all-saints\""] },
];
const motionAssets = ['brew-photo-motion.css', 'brew-photo-motion.js'];
const retiredNorwichAsset = retailAsset('norwich.js');
const absentRetailAssets = [
  ...motionAssets.map(file => version(retained, retailAsset(file))),
  retiredNorwichAsset,
  ...[current, retained].map(release => version(release, retiredNorwichAsset)),
];
const retailStaticAssets = [
  { path: retailAsset('cup-850.webp'),
    type: /image\/webp/,
    digest: '7d03af5f2d9be10398bc4af4aff19a3c6047e764d1bf96b25d030c43be076f9b',
  },
  { path: retailAsset('nunito-sans.woff2'),
    type: /font\/woff2/,
    digest: 'a7757035a29ad78f8516b013f9e9c81bfbefccd2965afef26d83cf6d8a53621a',
  },
  { path: retailAsset('sansita-700.woff2'),
    type: /font\/woff2/,
    digest: '6920e12077c1f733d4d574241b73af81d52682f8cf4c10f698b24d076b9c6a1c',
  },
];
const releasedAssets = reviewed.flatMap(({ origin, path, currentLink = current, retainedLink = retained, currentDigest, retainedDigest, retainedOnly,
  currentRawDigest = currentDigest, retainedRawDigest = retainedDigest }) => {
  const currentPaths = retainedOnly ? [] : [...new Set([current, currentLink])].map(id => version(id, path));
  const retainedPaths = retainedDigest ? [...new Set([retained, retainedLink])].map(id => version(id, path)) : [];
  return [
    ...(!retainedOnly ? [{ origin, path, digest: currentRawDigest, previousDigest: retainedRawDigest, cache: /must-revalidate/ }] : []),
    ...currentPaths.map(path => ({ origin, path, digest: currentDigest, cache: /immutable/ })),
    ...retainedPaths.filter(path => !currentPaths.includes(path))
      .map(path => ({ origin, path, digest: retainedDigest, cache: /immutable/ })),
  ];
});
const olderRetainedAssets = [
  { origin: retail, path: version('1d2525c7fc162050fb79', '/consumer-preview/assets/norwich.js'), digest: '2195fbee772b94d4074f938248891bd160ce8200f3404efb45af822577c4a921', cache: /immutable/ },
];
const assets = [...releasedAssets, ...retailStaticAssets.map(asset => ({ ...asset, origin: retail, cache: /max-age=86400/ }))];

function pinnedAsset(path) {
  const entry = reviewed.find(asset => asset.path === path);
  return version(entry.currentLink ?? current, path);
}

export function verifyAssetPins({ current, retained, reviewed }, requireIdenticalAssets = false) {
  assert.match(current, /^[a-f0-9]{20}$/, 'Reviewed browser asset graph');
  assert.match(retained, /^[a-f0-9]{20}$/, 'Reviewed previous browser asset graph');
  if (requireIdenticalAssets) {
    assert.equal(current, retained, 'Identical assets require matching browser asset graphs.');
  } else {
    assert.notEqual(current, retained, 'Matching browser asset graphs require --require-identical-assets.');
  }
  for (const { path, currentLink = current, retainedLink = retained, currentDigest, retainedDigest, retainedOnly,
    currentRawDigest = currentDigest, retainedRawDigest = retainedDigest } of reviewed) {
    assert.match(currentLink, /^[a-f0-9]{20}$/, 'Current fingerprint for ' + path);
    assert.match(retainedLink, /^[a-f0-9]{20}$/, 'Previous fingerprint for ' + path);
    if (retainedOnly) {
      assert.ok(!requireIdenticalAssets, 'Identical asset graphs require a current asset for ' + path);
      assert.equal(currentDigest, undefined, 'Removed asset has a current digest for ' + path);
      assert.equal(currentRawDigest, undefined, 'Removed asset has a current unversioned digest for ' + path);
      assert.match(retainedDigest ?? '', /^[a-f0-9]{64}$/, 'Previous digest for ' + path);
      continue;
    }
    assert.match(currentDigest, /^[a-f0-9]{64}$/, 'Current digest for ' + path);
    if (retainedDigest) assert.match(retainedDigest, /^[a-f0-9]{64}$/, 'Previous digest for ' + path);
    assert.match(currentRawDigest, /^[a-f0-9]{64}$/, 'Current unversioned digest for ' + path);
    if (retainedRawDigest !== undefined) assert.match(retainedRawDigest, /^[a-f0-9]{64}$/, 'Previous unversioned digest for ' + path);
    if (requireIdenticalAssets) {
      assert.equal(currentLink, retainedLink, 'Identical asset fingerprints for ' + path);
      assert.equal(currentRawDigest, retainedRawDigest, 'Identical unversioned asset digest for ' + path);
    }
    if (currentLink === retainedLink) assert.equal(currentDigest, retainedDigest, 'Shared immutable asset digest for ' + path);
  }
}

function verifyPins(revision, requireIdenticalAssets) {
  assert.match(revision ?? '', /^[a-f0-9]{40}$/, 'Pass the exact application SHA.');
  verifyAssetPins({ current, retained, reviewed }, requireIdenticalAssets);
}

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

async function verifyAssetPackage(assetRoot, revision, requireIdenticalAssets) {
  verifyPins(revision, requireIdenticalAssets);
  const manifest = JSON.parse(await readFile(join(assetRoot, '_releases/manifest.json'), 'utf8'));
  assert.equal(manifest.source, revision, 'Built asset manifest revision');
  assert.equal(manifest.current, current, 'Built browser asset graph');
  assert.equal(manifest.previous, retained, 'Previous browser asset graph');
  assert.ok(manifest.retained.includes(retained), 'Previous browser asset graph is retained');
  for (const { path, currentLink = current, retainedOnly } of reviewed) {
    if (retainedOnly) {
      assert.ok(!manifest.files.includes(path), 'Removed browser asset ' + path);
      continue;
    }
    assert.ok(manifest.files.includes(path), 'Built browser asset ' + path);
    assert.equal(manifest.byContent[path] ?? manifest.current, currentLink, 'Browser asset fingerprint ' + path);
  }
  // Synthetic preflight archives only the previous production graph. A complete package
  // also verifies earlier immutable URLs that we have already published.
  const packageAssets = [...assets, ...olderRetainedAssets.filter(asset =>
    manifest.retained.includes(asset.path.split('/')[2]))];
  await Promise.all(packageAssets.map(async ({ path, digest }) => {
    assert.equal(sha256(await readFile(join(assetRoot, path.slice(1)))), digest, `Asset digest for ${path}`);
  }));
  await Promise.all([
    ...updatedRetailPages.map(async ({ route, digest }) => {
      const page = '/consumer-preview' + route + 'index.html';
      assert.equal(sha256(await readFile(join(assetRoot, page.slice(1)))), digest, 'HTML digest for ' + page);
    }),
    ...absentRetailAssets.map(path => assert.rejects(access(join(assetRoot, path.slice(1))), { code: 'ENOENT' },
      'Asset must be absent at ' + path)),
  ]);
  console.log('Verified the exact package, changed storefront HTML, and current and retained browser assets.');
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

export async function verifyPublicAsset(request, { origin, path, digest, previousDigest, cache, type }, liveRetry) {
  const get = makeGet(request);
  const options = {
    type: type ?? (path.endsWith('.css') ? /text\/css/ : /javascript/), cache,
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

function verifyPublicAssets(revision, request, liveRetry, includesOlderAssets = true) {
  const get = makeGet(request);
  const retailSharedAssets = ['storefront-head.js', 'norwich-shop.css', 'norwich.css', 'style.css', 'storefront-navigation.css', 'pages.css', 'checkout.css'];
  const editorialAssets = ['norwich-pages.css', 'norwich-pages.js', 'app.js', 'editorial.css'];
  const supportAssets = ['norwich-pages.css', 'norwich-pages.js', 'app.js', 'support.css'];
  const retailRoutes = [
    ['/', ['app.js', 'home.css', 'norwich-home.css', 'norwich-home.js', 'brew-photo-motion.css']],
    ['/coffee/', ['app.js', 'shop.css']],
    ['/coffee/p/in-store-gift-card/', ['app.js', 'product-page.css']],
    ['/checkout/', ['app.js', 'norwich-pages.css', 'order-confirmation.css', 'checkout-motion.css']],
    ['/about/', editorialAssets],
    ['/location/', editorialAssets],
    ['/brewguides/', [...editorialAssets, 'brew-photo-motion.css']],
    ['/contact/', [...supportAssets, 'contact.js']],
    ['/shipping/', supportAssets],
    ['/privacy-policy/', supportAssets],
    ['/terms-conditions/', supportAssets],
    ['/account/', ['account-head.js', 'account-page.js', 'account.css', 'norwich-pages.css', 'checkout-motion.css']],
  ];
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
    ...retailRoutes.map(([path, pageAssets]) => get(path, retail, 200, {
      type: /text\/html/, cache: /no-store/,
      async read(response, url) {
        const html = await response.text();
        assert.ok(html.includes(`<meta name="sc-release" content="${revision}">`), 'Release marker on ' + url);
        const updatedPage = updatedRetailPages.find(page => page.route === path);
        for (const marker of updatedPage?.markers ?? []) {
          assert.ok(html.includes(marker), 'Storefront scene ' + marker + ' on ' + url);
        }
        const editorAssets = html.includes('id="consumer-design"') ? ['editor-render.css', 'editor-presentation.js'] : [];
        for (const file of [...retailSharedAssets, ...pageAssets, ...editorAssets]) {
          const attribute = file.endsWith('.css') ? 'href' : 'src';
          const expected = pinnedAsset(retailAsset(file));
          assert.ok(html.includes(`${attribute}="${expected}"`), 'Storefront asset ' + file + ' on ' + url);
        }
        for (const file of ['nunito-sans.woff2', 'sansita-700.woff2']) {
          assert.ok(html.includes(`<link rel="preload" href="${retailAsset(file)}" as="font"`), 'Font preload ' + file + ' on ' + url);
        }
        assert.doesNotMatch(html, /\bsrc="[^"\s]*\/norwich\.js["?]/, 'Retired Norwich entry point on ' + url);
        if (!pageAssets.includes('checkout-motion.css')) {
          assert.doesNotMatch(html, /\bhref="[^"\s]*\/checkout-motion\.css["?]/, 'Checkout motion stylesheet on ' + url);
        }
      },
    })),
    ...[staff, admin, rota].map(origin => get('/', origin, 302, { location: '/signin', cache: /no-store/ })),
    get('/orders/', staff, 302, { location: '/signin?next=%2Forders%2F', cache: /no-store/ }),
    get('/api/staff-orders/orders', staff, 401, requiresSignIn),
    ...['/api/admin/system-health', '/api/admin/backups'].flatMap(path => [
      get(path, admin, 401, requiresSignIn),
      ...[retail, trade].map(origin => get(path, origin, 404)),
    ]),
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
    ...absentRetailAssets.map(path => get(path, retail, 404)),
    ...[...assets, ...(includesOlderAssets ? olderRetainedAssets : [])].map(asset => verifyPublicAsset(request, asset, liveRetry)),
  ]);
}

async function verifyFixture(appRoot, revision, requireIdenticalAssets) {
  verifyPins(revision, requireIdenticalAssets);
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
    const manifest = JSON.parse(await readFile(join(appRoot, 'public/_releases/manifest.json'), 'utf8'));
    await verifyPublicAssets(revision, request, undefined,
      olderRetainedAssets.every(asset => manifest.retained.includes(asset.path.split('/')[2])));
    const get = makeGet(request);
    const searchPath = '/api/admin/search';
    const search = (origin, cookie) => fixture.runtime.dispatchFetch(origin + searchPath, {
      method: 'POST',
      redirect: 'manual',
      headers: { origin, 'content-type': 'application/json', ...(cookie && { cookie }) },
      body: JSON.stringify({ q: 'review-fixture', scope: 'all', hidden: true }),
    });
    const signedOutSearch = await search(admin);
    assert.equal(signedOutSearch.status, 401, 'Signed-out Admin search');
    assert.equal((await signedOutSearch.json()).code, 'unauthenticated');
    const authorizedSearch = await search(admin, fixture.cookie);
    assert.equal(authorizedSearch.status, 200, 'Authorized Admin search');
    assert.match(authorizedSearch.headers.get('cache-control') ?? '', /no-store/);
    const searchResult = await authorizedSearch.json();
    assert.deepEqual(searchResult.results, [], 'The fresh fixture has no matching records');
    assert.ok(Array.isArray(searchResult.unavailable), 'Search reports unavailable result types');
    for (const origin of [retail, trade]) {
      const response = await search(origin);
      assert.equal(response.status, 404, 'Admin search is unavailable on ' + origin);
      await response.body?.cancel();
    }
    const staffPages = [
      [staff, '/', ['/diary/core.js', '/diary/start.js', '/diary/today.js', '/diary/shell.js', '/diary/workspace-refinements.css']],
      [staff, '/orders/', ['/orders/orders.css', '/orders/orders.js', '/orders/account.css', '/shared/wholesale-preparation.css']],
      [rota, '/', ['/rota/rota.css', '/rota/rota.js', '/rota/leave.css', '/rota/planner.css']],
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
    const { version: releaseVersion } = JSON.parse(await readFile(join(appRoot, 'public/_releases/manifest.json'), 'utf8'));
    await get('/', admin, 200, {
      headers: { cookie: fixture.cookie }, type: /text\/html/, cache: /no-store/,
      async read(response, url) {
        const html = await response.text();
        assert.ok(html.includes(`<meta name="sc-release" content="${revision}">`), 'Release marker on ' + url);
        assert.ok(html.includes(`<script type="application/x-sc-script" data-sc-module="SCAdminStarted" data-sc-required src="${pinnedAsset(startup)}"></script>`), 'Admin startup module URL on ' + url);
        assert.ok(html.includes('aria-label="Search Admin"'), 'Universal Admin search entry point on ' + url);
        if (releaseVersion) {
          assert.match(releaseVersion, /^\d{4}\.\d{2}\.\d{2}\.\d{4}$/);
          assert.ok(html.includes(`<meta name="sc-version" content="${releaseVersion}">`), 'Admin version marker on ' + url);
        } else {
          assert.doesNotMatch(html, /name="sc-version"/, 'Admin omits the version for a synthetic checkout on ' + url);
        }
        for (const path of [workspace, feature, allocationFeature, receiptsFeature, quickbooksFeature, historyFeature, '/admin/settings.js', '/admin/royal-mail-checks.js']) {
          assert.ok(html.includes(`src="${pinnedAsset(path)}"`), 'Admin script URL for ' + path + ' on ' + url);
        }
        assert.ok(html.includes(`<link rel="stylesheet" href="${pinnedAsset(stylesheet)}">`), 'Payment Hub stylesheet URL on ' + url);
        for (const asset of [historyStylesheet, '/admin/admin.css', '/admin/settings.css', '/admin/workspace-team.css', '/shared/workspace-theme.css']) {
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
  console.log('Verified host boundaries and exact browser assets in the local Worker.');
}

export async function verifyLiveRelease(revision, request = fetch, requireIdenticalAssets = false) {
  verifyPins(revision, requireIdenticalAssets);
  await verifyPublicAssets(revision, request, {
    now: () => performance.now(), wait: pause, duration: 90_000, interval: 5_000,
  });
  console.log('Verified the live release marker, signed-out access boundaries, and current and retained browser assets for ' + revision);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [mode, ...args] = process.argv.slice(2);
  const local = mode === '--package' || mode === '--fixture';
  const [option, ...extra] = args.slice(local ? 2 : 0);
  assert.ok((option === undefined || option === '--require-identical-assets') && extra.length === 0,
    'Unexpected asset audit arguments.');
  const requireIdenticalAssets = option === '--require-identical-assets';
  if (mode === '--package') {
    await verifyAssetPackage(args[0], args[1], requireIdenticalAssets);
  } else if (mode === '--fixture') {
    await verifyFixture(args[0], args[1], requireIdenticalAssets);
  } else {
    await verifyLiveRelease(mode, fetch, requireIdenticalAssets);
  }
}
