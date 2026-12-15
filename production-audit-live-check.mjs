import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { access, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const current = 'd5d2fb1cb08ae82d5396';
const retained = '363b4e5ab686cd9f1b68';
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
    currentDigest: 'cf2f548a1a6e3023d83310623ff801c18616c4b6db0d91b73c04354a3f75669f',
    retainedDigest: 'cf2f548a1a6e3023d83310623ff801c18616c4b6db0d91b73c04354a3f75669f',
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
    currentDigest: '65b1f45208603737359a87aa58ead295d2640c669d0fb0a522a44cfb9c7b9600',
    retainedDigest: '65b1f45208603737359a87aa58ead295d2640c669d0fb0a522a44cfb9c7b9600',
  },
  { origin: retail, path: '/consumer-preview/assets/checkout.css',
    currentDigest: '9989225977e1bc89b397d64316a1a77e8acd3c46bdba63cf939bb91f6fe8fd40',
    retainedDigest: '9989225977e1bc89b397d64316a1a77e8acd3c46bdba63cf939bb91f6fe8fd40',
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
    currentDigest: 'f065e8478b476acdfb8560c76407b516d829b6912d2f101e1568a2c4b17d5609',
    retainedDigest: 'f065e8478b476acdfb8560c76407b516d829b6912d2f101e1568a2c4b17d5609',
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
    retainedDigest: 'd94fe859f6656ce5342b35a3615d8856bf91d79f4ceff82a5df9e4b04b2ec927',
  },
  { origin: retail, path: '/consumer-preview/assets/finder.js',
    currentDigest: '7e0de8876072d4344880b08affe950bb76fa8c2ad9be0717f38f04e6cabe7b2f',
    retainedDigest: '7e0de8876072d4344880b08affe950bb76fa8c2ad9be0717f38f04e6cabe7b2f',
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
    retainedDigest: '0784be81d28cf543d90746774773781adf88bf5b6a9870e7b2fc79f6fde4f165',
  },
  { origin: retail, path: '/consumer-preview/assets/norwich-home.css',
    currentDigest: '249f7a803b58d5892f7960701b414016fea78dcad4745ae19a9fdfbfc0307475',
    retainedDigest: '249f7a803b58d5892f7960701b414016fea78dcad4745ae19a9fdfbfc0307475',
  },
  { origin: retail, path: '/consumer-preview/assets/norwich-home.js',
    currentDigest: '9b86ca65f879ee33a7599a8586d9c752200382e27690865b1f49cebb99d02843',
    retainedDigest: '9b86ca65f879ee33a7599a8586d9c752200382e27690865b1f49cebb99d02843',
  },
  { origin: retail, path: '/consumer-preview/assets/norwich-pages.css',
    currentDigest: '27c251582f84d8f88e9b9191ff3576e2dc487454552d457d0ced7288ab4d1e6b',
    retainedDigest: '27c251582f84d8f88e9b9191ff3576e2dc487454552d457d0ced7288ab4d1e6b',
  },
  { origin: retail, path: '/consumer-preview/assets/norwich-pages.js',
    currentDigest: 'feb3ae6183df2e5c9dd4fb261aa34fa6617df3d9621db56938cfccb046f5901f',
    retainedDigest: 'feb3ae6183df2e5c9dd4fb261aa34fa6617df3d9621db56938cfccb046f5901f',
  },
  { origin: retail, path: '/consumer-preview/assets/norwich-shop.css',
    currentDigest: '8b59b34cf75267cf900e7f15825b6c1de080a5d17792f5b2852055f2198459b4',
    retainedDigest: '8b59b34cf75267cf900e7f15825b6c1de080a5d17792f5b2852055f2198459b4',
  },
  { origin: retail, path: '/consumer-preview/assets/norwich-shop.js',
    currentDigest: '8b88b222c0faaa460daa686c647fca55bd372cec0374b70a7df0e49bb9c3327e',
    retainedDigest: '8b88b222c0faaa460daa686c647fca55bd372cec0374b70a7df0e49bb9c3327e',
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
    currentDigest: 'eaec80c301dcbdab27cc66fbfce897f31115f2e98b2926caa799a17d765702c7',
    retainedDigest: 'eaec80c301dcbdab27cc66fbfce897f31115f2e98b2926caa799a17d765702c7',
  },
  { origin: retail, path: '/consumer-preview/assets/product-page.js',
    currentDigest: '881e2353d4e8bb46ddb9a6b2fe0c147fc86e854d32bcd1508da09f0a176f6612',
    retainedDigest: '881e2353d4e8bb46ddb9a6b2fe0c147fc86e854d32bcd1508da09f0a176f6612',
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
    currentDigest: '8a33dc2523ecc13f0b958b941b7dc470030773b5f9ee2477b34ed42b0c7f3c74',
    retainedDigest: '8a33dc2523ecc13f0b958b941b7dc470030773b5f9ee2477b34ed42b0c7f3c74',
  },
  { origin: retail, path: '/consumer-preview/assets/shop.css',
    currentDigest: '01c724b31bb8f83b33caf4bc7b0da754e0df36edd23e22a5db56d1e4d3d95669',
    retainedDigest: '01c724b31bb8f83b33caf4bc7b0da754e0df36edd23e22a5db56d1e4d3d95669',
  },
  { origin: retail, path: '/consumer-preview/assets/store.js',
    currentDigest: '1b2621067e30e06788d5b3a94e72977ffa97577a7c38f3e360791d96de09e3b9',
    retainedDigest: '1b2621067e30e06788d5b3a94e72977ffa97577a7c38f3e360791d96de09e3b9',
  },
  { origin: retail, path: '/consumer-preview/assets/storefront-head.js',
    currentDigest: '5ddb62bcb52cc89ee2df7cafee84c28c1dcd11fd0306c51bd37cb6c45f26c787',
    retainedDigest: '5ddb62bcb52cc89ee2df7cafee84c28c1dcd11fd0306c51bd37cb6c45f26c787',
  },
  { origin: retail, path: '/consumer-preview/assets/storefront-navigation.css',
    currentDigest: '80818ceb644331f8f0605d4c947d094f7a12dcc990bcc1b410a5ba53f239fbb4',
    retainedDigest: '80818ceb644331f8f0605d4c947d094f7a12dcc990bcc1b410a5ba53f239fbb4',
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
    currentDigest: '2a50bbb95b917e9c4cf7bacd1e8297544649d619017fc9be4b0695c6096636c8',
    retainedDigest: '2a50bbb95b917e9c4cf7bacd1e8297544649d619017fc9be4b0695c6096636c8',
  },
  { origin: rota, path: '/rota/staffing.js',
    currentDigest: '8d7e0f31fb766e8a8db96f8cef91a77d737a40c5e7d0a48c986d5794b099f70e',
    retainedDigest: '8d7e0f31fb766e8a8db96f8cef91a77d737a40c5e7d0a48c986d5794b099f70e',
  },
  { origin: admin, path: '/admin/admin.js',
    currentLink: 'f363a7d139648b609759',
    currentDigest: 'c8273b05fcd261cae1a27632e8db2da9e44abe56b04b7a4e5688beb597a2a2cd',
    retainedLink: 'f363a7d139648b609759',
    retainedDigest: 'c8273b05fcd261cae1a27632e8db2da9e44abe56b04b7a4e5688beb597a2a2cd',
  },
  { origin: admin, path: '/admin/wholesale.js',
    currentDigest: '9f5610007d3d5e77424dca1ff673720e75e76ea8881a428a6e9ead581236ad75',
    retainedDigest: 'df44eec49248ca13479adb522f0c0dd862446d6dbdce140f108ca55c425d2a3d',
  },
  { origin: admin, path: '/admin/wholesale-invoice-workspace.js',
    currentDigest: '12d4eb16720013a9a416a5eb660659364de87d1da37646ab5e55a275bd39ea6e',
    retainedDigest: '12d4eb16720013a9a416a5eb660659364de87d1da37646ab5e55a275bd39ea6e',
  },
  { origin: admin, path: '/admin/wholesale-invoices.js',
    currentDigest: '7a4315e1268b2573384f8a4b59a38563608412bce2ad5b9f9a78986ade697e77',
    retainedDigest: '7a4315e1268b2573384f8a4b59a38563608412bce2ad5b9f9a78986ade697e77',
  },
  { origin: admin, path: '/admin/wholesale-invoices.css',
    currentLink: 'fcb076809dd877637a19',
    currentDigest: '4323c5b151ab9abb4529d3d47de9c938ecc89f2770bd074ce82a20192a0e6b86',
    retainedLink: 'fcb076809dd877637a19',
    retainedDigest: '4323c5b151ab9abb4529d3d47de9c938ecc89f2770bd074ce82a20192a0e6b86',
  },
  { origin: admin, path: '/admin/payment-hub-receipts.js',
    currentDigest: '94aa332900c4f06c2da1ef14fc30606895b721e3337a65a58408fb13f8bba6e2',
    retainedDigest: '94aa332900c4f06c2da1ef14fc30606895b721e3337a65a58408fb13f8bba6e2',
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
    currentLink: '5208c64d13d89e228a53',
    currentDigest: '71ae8f862c592e409dcb2c03303664f4c85a2b40153e9549e3bbeb96d61986c4',
    retainedLink: '5208c64d13d89e228a53',
    retainedDigest: '71ae8f862c592e409dcb2c03303664f4c85a2b40153e9549e3bbeb96d61986c4',
  },
  { origin: admin, path: '/admin/wholesale-insights.js',
    currentDigest: 'd5b0de1d78a92aaf61cbbf5db304c771d794f047a672748136ce53ed29d07886',
    currentRawDigest: '7d5a920531ee1fafb8fa71945f23b6970e02763805eb63d9c3f932ea76383176',
    retainedDigest: 'c90b0fc3d49fc44c64e88fe043f89ffd3d56e7bb7fb8a23f8240923e67209fea',
    retainedRawDigest: '7d5a920531ee1fafb8fa71945f23b6970e02763805eb63d9c3f932ea76383176',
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
    currentLink: 'fd7e1570668ca4dbe410',
    currentDigest: 'bd491f61b7d24349d159813e422bb481e49a61d322c615ae698cbc89d6bce5da',
    retainedLink: 'fd7e1570668ca4dbe410',
    retainedDigest: 'bd491f61b7d24349d159813e422bb481e49a61d322c615ae698cbc89d6bce5da',
  },
  { origin: admin, path: '/admin/consumer-collection.js',
    currentDigest: 'f888ec2bf56dcbacb6a321b36861433d1fe088a5b8d9d2c61b219f430da766d0',
    retainedDigest: 'f888ec2bf56dcbacb6a321b36861433d1fe088a5b8d9d2c61b219f430da766d0',
  },
  { origin: admin, path: '/admin/consumer.js',
    currentDigest: '74a83ebd5690af2de3b6b06f57f0c460da7b4707f6b8b1b791c767b081a7c9f0',
    retainedDigest: '74a83ebd5690af2de3b6b06f57f0c460da7b4707f6b8b1b791c767b081a7c9f0',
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
    currentDigest: '253e3e9946f8835521d7272edf1f180508b58aade2b969bda9bc7ac1b09fef4b',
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
    currentLink: '4d3a2f12fcaffd94f230',
    currentDigest: '05b5cc724fdae8218cbbed838544be9e9377ff710b2ef729e80bda6889999df9',
    retainedLink: '4d3a2f12fcaffd94f230',
    retainedDigest: '05b5cc724fdae8218cbbed838544be9e9377ff710b2ef729e80bda6889999df9',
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
    currentLink: '12630dc6fb7dcea1f0d8',
    currentDigest: '8eac04f399920a764f9a57183ca4be369ab8a1b46947180cce3851d0fd928575',
    retainedLink: '12630dc6fb7dcea1f0d8',
    retainedDigest: '8eac04f399920a764f9a57183ca4be369ab8a1b46947180cce3851d0fd928575',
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
    currentLink: 'aacc83d934454c306915',
    currentDigest: '6b12f0a454f24fcc97ff9c86ca647dde264f1a63baa822266a33daa1a48d870f',
    retainedLink: 'aacc83d934454c306915',
    retainedDigest: '6b12f0a454f24fcc97ff9c86ca647dde264f1a63baa822266a33daa1a48d870f',
  },
  { origin: admin, path: '/admin/overview.js',
    currentDigest: '3dd84de422b74eb69c862d169542a2c939eb304cd0378ef36ec97e3241386d7b',
    retainedDigest: '3dd84de422b74eb69c862d169542a2c939eb304cd0378ef36ec97e3241386d7b',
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
    currentDigest: 'bc815e2a2193befeefeeac0395cded8d412e90204fc41c4438827868baf50506',
    currentRawDigest: 'a42d79957f39e00e1c3292bf335c94356cd4f193c0c2f258dc3b9b1869924bc2',
    retainedDigest: 'bf6bdb21be406ae67f75c090cf9690e875424ef5b8cc8459f7c1584dc807379c',
    retainedRawDigest: 'a42d79957f39e00e1c3292bf335c94356cd4f193c0c2f258dc3b9b1869924bc2',
  },
  { origin: staff, path: '/claude-shim.js',
    currentLink: '3a73700dfd76692cdeb0',
    currentDigest: 'a31a7aacb8bdd9b609c2282d0e0a3f7f4b36e997ed0af461b9a788b9ac3e5715',
    retainedLink: '3a73700dfd76692cdeb0',
    retainedDigest: 'a31a7aacb8bdd9b609c2282d0e0a3f7f4b36e997ed0af461b9a788b9ac3e5715',
  },
  { origin: trade, path: '/wholesale/wholesale.js',
    currentDigest: '99e3d26569884845438ecc324b55adb191dc77294ecd17c05acf8cb3bf9ecbbb',
    retainedDigest: '99e3d26569884845438ecc324b55adb191dc77294ecd17c05acf8cb3bf9ecbbb',
  },
  { origin: retail, path: '/consumer-preview/assets/brew-photo-motion.css',
    currentDigest: '10902de233b74ccd89ac2955c13a37fec7efa77b54802d5690455149d6f35ea8',
    retainedDigest: '10902de233b74ccd89ac2955c13a37fec7efa77b54802d5690455149d6f35ea8',
  },
  { origin: retail, path: '/consumer-preview/assets/brew-photo-motion.js',
    currentDigest: 'bcf73e3eb0a8ac575697a296444efd4aea10b5fe8a9eb68bba1e0be911965348',
    retainedDigest: 'bcf73e3eb0a8ac575697a296444efd4aea10b5fe8a9eb68bba1e0be911965348',
  },
  { origin: admin, path: '/admin/consumer.css',
    currentLink: '97b68f2d103dde796746',
    currentDigest: '4489a5667e47235425b3169a8ab4f1656c65979777379a9ce78dab72c8b5b104',
    retainedLink: '97b68f2d103dde796746',
    retainedDigest: '4489a5667e47235425b3169a8ab4f1656c65979777379a9ce78dab72c8b5b104',
  },
  { origin: retail, path: '/consumer-preview/assets/checkout-diagnostics.js',
    currentDigest: '3dfbbc7c71963dac5bac30b0a2ba74d40635f773e128b564fdfca02ab99b8185',
    retainedDigest: '3dfbbc7c71963dac5bac30b0a2ba74d40635f773e128b564fdfca02ab99b8185',
  },
  { origin: retail, path: '/consumer-preview/assets/coffee-recommendations.js',
    currentDigest: '8789615ffd8de4fb2d7dde62eaf3ad9af9b266efd06d6e8981051c7caea9c91d',
    retainedDigest: '8789615ffd8de4fb2d7dde62eaf3ad9af9b266efd06d6e8981051c7caea9c91d',
  },
  { origin: retail, path: '/consumer-preview/assets/coffee-restock.js',
    currentDigest: '4b818ddfdf6d2898c70936d621072f6c9454012cc4a1ff0aeed5506f4342de81',
    retainedDigest: '4b818ddfdf6d2898c70936d621072f6c9454012cc4a1ff0aeed5506f4342de81',
  },
  { origin: retail, path: '/consumer-preview/assets/restock-plan.js',
    currentDigest: 'becbd24592786e7b59c5a3586ac864b8a2b6cf019aa652bc1a60ef25c25a5b82',
    retainedDigest: 'becbd24592786e7b59c5a3586ac864b8a2b6cf019aa652bc1a60ef25c25a5b82',
  },
  { origin: rota, path: '/rota/staffing-plan.js',
    currentDigest: '33e90e506e51d7fd7a3a6fdcd3f2c54631beb835d5e98d3843c3e39a4e76356e',
    retainedDigest: '33e90e506e51d7fd7a3a6fdcd3f2c54631beb835d5e98d3843c3e39a4e76356e',
  },
  { origin: staff, path: '/shared/dispatch-plan.js',
    currentDigest: 'eee20f1588ee87e3bbe2b1c4952ab8051045c4be51f553bdae621f8b87a24703',
    retainedDigest: 'eee20f1588ee87e3bbe2b1c4952ab8051045c4be51f553bdae621f8b87a24703',
  },
  { origin: staff, path: '/shared/sales-bridge.js',
    currentDigest: 'f13cf9f201ff7b8e7b702216f0b3e60e4bb58c74a7a1d2ec39a0a7a941b7b916',
    retainedDigest: 'f13cf9f201ff7b8e7b702216f0b3e60e4bb58c74a7a1d2ec39a0a7a941b7b916',
  },
  { origin: trade, path: '/wholesale/wholesale.css',
    currentLink: '059329f19b1de7a00109',
    currentDigest: 'df10dd155a3a2242e8f43cc12e718db95f0203c48ec18113cf86d5d92a2cd9a7',
    retainedLink: '059329f19b1de7a00109',
    retainedDigest: 'df10dd155a3a2242e8f43cc12e718db95f0203c48ec18113cf86d5d92a2cd9a7',
  },
  { origin: admin, path: '/admin/crm-account-consolidation.css',
    currentLink: '83c49002a5d6c82f7c47',
    currentDigest: '7d60ff451014650296f7b81caeeb31965996631a1573b20c95d9bf702009c2ee',
    retainedLink: '83c49002a5d6c82f7c47',
    retainedDigest: '7d60ff451014650296f7b81caeeb31965996631a1573b20c95d9bf702009c2ee',
  },
  { origin: admin, path: '/admin/crm-account.css',
    currentLink: 'b763732e3f5e8335d9c9',
    currentDigest: '50ed119fde4397354b279e744ebf2bc0e3d716f1b53775622913cc86ce36646e',
    retainedLink: 'b763732e3f5e8335d9c9',
    retainedDigest: '50ed119fde4397354b279e744ebf2bc0e3d716f1b53775622913cc86ce36646e',
  },
  { origin: admin, path: '/admin/crm-account.js',
    currentDigest: '955305c76c668c62f2a730874417ebcbab65ca5e778eb8fe6efb005c2666d9df',
    retainedDigest: '955305c76c668c62f2a730874417ebcbab65ca5e778eb8fe6efb005c2666d9df',
  },
  { origin: admin, path: '/admin/crm.css',
    currentLink: '6a6aac32dbb2edeb27c1',
    currentDigest: '136f4b7515d6d874e1f9c70e6af8a3a6f1370f31fb8de3d89bc8dc224258df6d',
    retainedLink: '6a6aac32dbb2edeb27c1',
    retainedDigest: '136f4b7515d6d874e1f9c70e6af8a3a6f1370f31fb8de3d89bc8dc224258df6d',
  },
  { origin: admin, path: '/admin/crm.js',
    currentDigest: 'edb80c46482d3642771fa856cad7c932264518db6097e880a497307a10dd4916',
    retainedDigest: 'edb80c46482d3642771fa856cad7c932264518db6097e880a497307a10dd4916',
  },
  { origin: admin, path: '/admin/royal-mail-tracking.css',
    currentLink: '4c61b5dbd35450ca588c',
    currentDigest: '3fa019b4c42546bd1f9416754ee2e4646fcfbb9f7c2246dd8a4b86a98910e64d',
    retainedLink: '56f76b8da2ed249dccc1',
    retainedDigest: 'a3375b55a493780727b69b4adf393e09a9e34131d3d6cca822a637daa1c4da14',
  },
  { origin: admin, path: '/admin/royal-mail-tracking.js',
    currentDigest: 'e13ae0c2a9a1913e5604621c951cb65529c6425386d728f3b28568ceffc96e2b',
    retainedDigest: '5eacbb9d564791ff9588721383b8d0c69bf2b62f4c00bb4583a50540f7a3e541',
  },
  { origin: staff, path: '/orders/shipping.js',
    currentDigest: '9d7b8b5cc7e6ec3f3faee61b0f8ba97154bf33be5b269f181aad134e4872b715',
    retainedDigest: '871a57495fce8ded52d111b41a2fa313c516d0e41f8700870fd8432c06718042',
  },
  { origin: staff, path: '/shared/wholesale-preparation.js',
    currentLink: '8659920907234140f789',
    currentDigest: '55babaa79f9e1cc3d90ef765aaa9614fd0137500e89cc7976adf951334f58d1d',
    retainedLink: '766c2502a043dd171da7',
    retainedDigest: '7c24ee51042e67d5fe81f717439a01685ddc2daa2353440c5129f87cf0e68875',
  },
];
const updatedRetailPages = [
  { route: '/', digest: 'd56d416c3cf47f2270f42da99a61ce42895a817c44a244e36def7ea3bb6d8c40', markers: [] },
  { route: '/about/', digest: '8dae53e1c4697dacd801d3e126b461486a63ba92f207365a808b034b7bc3f8d2', markers: ["data-editorial-scene=\"roastery\"","data-editorial-scene=\"dove\""] },
  { route: '/account/', digest: '37e65517afdcfe6c4205a26bed0b5bfa560565555945c765abca74dc5faad672', markers: ["href=\"/coffee/#coffee-restock\""] },
  { route: '/brewguides/', digest: '6c90b21476c9d8b5239337d67b864f01feadd72c431b7b1c1f85bd03a44b424c', markers: ["data-editorial-scene=\"espresso\""] },
  { route: '/checkout/', digest: '209d304a69be0304ef73852ebe2d5c8757f348cd91b6f53646cc5a99373c48c8', markers: ["id=\"checkout-diagnostics\"","data-checkout-diagnostics-report"] },
  { route: '/coffee/', digest: '7152dfa2c7f8b43dbe6a3a6ba2f1ccecb8145dd12b2407b197848bdfc85cf1fb', markers: ["data-shop-recommendations","id=\"coffee-restock\""] },
  { route: '/contact/', digest: '4cbc39089f1c4e5062c8502c267306cdb79d8d5fa73939d2177116c3749d0178', markers: ["data-editorial-scene=\"pottergate\""] },
  { route: '/location/', digest: 'e8903ba0077c8d327b414a83770fbb429d6fa00668e33dd0ea6c54dc8a9b71a9', markers: ["data-editorial-scene=\"dove\"","data-editorial-scene=\"pottergate\"","data-editorial-scene=\"all-saints\""] },
];
const retiredNorwichAsset = retailAsset('norwich.js');
const absentRetailAssets = [
  version('2c835d08a2523a40ef53', '/consumer-preview/assets/checkout-diagnostics.js'),
  version('2c835d08a2523a40ef53', '/consumer-preview/assets/coffee-recommendations.js'),
  version('2c835d08a2523a40ef53', '/consumer-preview/assets/coffee-restock.js'),
  version('2c835d08a2523a40ef53', '/consumer-preview/assets/restock-plan.js'),
  version('609ded2f4b03ec2bcb91', '/consumer-preview/assets/brew-photo-motion.css'),
  version('609ded2f4b03ec2bcb91', '/consumer-preview/assets/brew-photo-motion.js'),
  retiredNorwichAsset,
  ...[current, retained, '15fc3ae5c709f45bb7f2'].map(release => version(release, retiredNorwichAsset)),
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
    ...(!retainedOnly ? [{ origin, path, digest: currentRawDigest, previousDigest: retainedRawDigest,
      propagation: !retainedDigest, cache: /must-revalidate/ }] : []),
    ...currentPaths.map(path => ({ origin, path, digest: currentDigest,
      propagation: !retainedPaths.includes(path), cache: /immutable/ })),
    ...retainedPaths.filter(path => !currentPaths.includes(path))
      .map(path => ({ origin, path, digest: retainedDigest, cache: /immutable/ })),
  ];
});
const olderRetainedAssets = [
  { origin: retail, path: '/_releases/1d2525c7fc162050fb79/consumer-preview/assets/norwich.js', release: '1d2525c7fc162050fb79', digest: '2195fbee772b94d4074f938248891bd160ce8200f3404efb45af822577c4a921', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/account-head.js', release: '609ded2f4b03ec2bcb91', digest: 'e396dfcd05da9ed0acc91400583db0188be681bc1485478cce79b6674158de91', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/account-page.js', release: '609ded2f4b03ec2bcb91', digest: '4765eea6a214454e93ffd93aef5fbe699b48e3c62661129c6c8777660c8ad77a', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/account-store.js', release: '609ded2f4b03ec2bcb91', digest: 'f832ff3747fb2ee5780e51adc6172f4ecc9cbb02c6519fb73206de3ad7b727fc', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/account.css', release: '609ded2f4b03ec2bcb91', digest: '2cd29833b5bb44db700bdb9db8dc57acc499d91c3d155e19cb2b6713cdd41759', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/account.js', release: '609ded2f4b03ec2bcb91', digest: '28baa47c7df0c2a0e58c6a3e7870a31f7c8691cc3d675c3791eb576fb200fa9e', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/app.js', release: '609ded2f4b03ec2bcb91', digest: '84ef7f2eb4f000fbae48415aa3c0a8a6772320b67515539b7531e8158344788d', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/availability.js', release: '609ded2f4b03ec2bcb91', digest: '0a3976935347b39cb630a23491cc63aab2cd456810fe8fc208ce89b1b60b76dc', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/beta-orders.js', release: '609ded2f4b03ec2bcb91', digest: 'c7e1a68a5a61d6b103622a4320ede9536418b5676ccabbfc23683c0fdf31fee9', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/checkout-motion.css', release: '609ded2f4b03ec2bcb91', digest: 'c63184dfe75c99ab65080f5b6a6c3e539ee7cd2edb848212880c22fb74ff2c3c', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/checkout-motion.js', release: '609ded2f4b03ec2bcb91', digest: 'c809e0d66b14835785bf439bb55147f09aada235fd90101d323873faa39a3f9b', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/checkout-page.js', release: '609ded2f4b03ec2bcb91', digest: '2d700264cefba1583557ff008504ba0bd4a5c7a57abfa37b7d7e9eb0bd827c2d', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/checkout.css', release: '609ded2f4b03ec2bcb91', digest: '1d41d856d35d79ae9d7fb5776425d7fc5e896b0403ff6c91af1ad1abdb994d99', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/checkout.js', release: '609ded2f4b03ec2bcb91', digest: 'aaa7165552014edd4ee388189a9cee399609ba90b86dad71135bc75922bc908b', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/coffee-filters.js', release: '609ded2f4b03ec2bcb91', digest: '24480c0cdf1b0b3ec7691e505e77172356fcaafb1838b188bfd7712425f59bc8', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/collection.js', release: '609ded2f4b03ec2bcb91', digest: '79de352485026d8e161b04ed80eed7648ff13a781fc9d1e0720e5bb1fa4b959b', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/contact.js', release: '609ded2f4b03ec2bcb91', digest: '741e6a2004cc72aa5e02e1191fb71ea33e2ade28b33dcb8efd6a942bc7c8d932', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/editor-inventory.js', release: '609ded2f4b03ec2bcb91', digest: '8d943efc398e35866b82ea111f74382cad386078b5162fe8bdadd0ce12f19772', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/editor-layout.js', release: '609ded2f4b03ec2bcb91', digest: 'b33394aff18499bb94b4a70753eb888dd25d5073b6787aadf2873b0d39c958df', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/editor-model.js', release: '609ded2f4b03ec2bcb91', digest: 'b0c89aec3d9cc036ec2ff77cec1e75c07844a8389b71c0e713a8c8b7d80c1ce2', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/editor-photo-url.js', release: '609ded2f4b03ec2bcb91', digest: '3e48b731edf58ca1241546462da08845cc1239d869ae113714bc07d6f721898e', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/editor-presentation.js', release: '609ded2f4b03ec2bcb91', digest: '3e2cf9c850edc2d297ae00104e14927cc89cc4b517f23fc86db150d477b0faac', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/editor-render.css', release: '609ded2f4b03ec2bcb91', digest: 'e6fd7dd93206bd5ab95054c808516f683a4eba1d2c2cd85a72d871fd697f42e7', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/editor-render.js', release: '609ded2f4b03ec2bcb91', digest: '8ff7642f70f2a58a46920e9664ea70eff982ce745773e1530381a95e24d49653', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/editor-seo.js', release: '609ded2f4b03ec2bcb91', digest: 'eff46faa0c27b2109c6be6b77040bc2915a035166d4a257764566dbb21f197d5', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/editor-shop-widgets.js', release: '609ded2f4b03ec2bcb91', digest: 'f83c2668c8c0dda221eff6afd19ad189eb56c6e06c4a499a619edfb9d9f11136', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/editor-text.js', release: '609ded2f4b03ec2bcb91', digest: '581b9d1fb75e5c72eb9420e433902f4511e213013e4b80619fab0c2c2992a5b0', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/editorial.css', release: '609ded2f4b03ec2bcb91', digest: '08fe8ba32ea321419886959dc58ed690172cab1672458619fa31a35cfe2e7bdd', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/finder.js', release: '609ded2f4b03ec2bcb91', digest: '203b51fce64a0f597ec5f02ad39138adf2107d940d8c97ea95cf381819cfe04a', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/home.css', release: '609ded2f4b03ec2bcb91', digest: '3bedaa8768ed4b7da358976814f18ba5cbe61e944f4e8988357a770e59ab347a', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/home.js', release: '609ded2f4b03ec2bcb91', digest: 'b8f6f193a9c4a975f31c69a71593d47b20e0e76c4c0db9d794be2dcde7d4a532', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/html.js', release: '609ded2f4b03ec2bcb91', digest: '10285239af1f117dee8edaf73cb105817282c3e297c5921fd2fd533d890b25d0', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/norwich-city.js', release: '609ded2f4b03ec2bcb91', digest: 'abcdb87661ee7cf9b7815ada4b4f7046adc6bff116af325f6039b9bdb1b10ec9', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/norwich-home.css', release: '609ded2f4b03ec2bcb91', digest: 'd5a98e19ff0d185b30268065b434609655b6789992cbfd6c0e3be365ea2156f6', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/norwich-home.js', release: '609ded2f4b03ec2bcb91', digest: '3829f86bed6261aca421671e5b2b45554a2215ec7e6efa4cf50509b0c67c34e2', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/norwich-pages.css', release: '609ded2f4b03ec2bcb91', digest: 'd0e36ab284cb7cb7b5854f55e4d594e301a6969db12a7efad580004029617be4', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/norwich-pages.js', release: '609ded2f4b03ec2bcb91', digest: '8f1bcdbbcd8c03d801895860147843b7c8cdb61b3ee5ce74f60f8c2410caca61', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/norwich-shop.css', release: '609ded2f4b03ec2bcb91', digest: 'c274051212a3a0c2c919cd8ef989314d21fd45a004900209fb6c2e64bc1ac90e', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/norwich-shop.js', release: '609ded2f4b03ec2bcb91', digest: '43b2089226955faf2af0ba2f6fd270215b28d55148acb699e5162128fc0d3c62', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/norwich.css', release: '609ded2f4b03ec2bcb91', digest: '55804cfd20b41e7b591184103282330a4632a6a58a9466204fb35efd83dbd823', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/order-confirmation.css', release: '609ded2f4b03ec2bcb91', digest: '60a039b3423f9ccd78105615d053fe219bfea895e7540c7461e7f57344ed00db', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/order-confirmation.js', release: '609ded2f4b03ec2bcb91', digest: '819d1e031e3d0c563cc29b82b4a96b36412fe295c1a935121d0b3e8079971967', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/pages.css', release: '609ded2f4b03ec2bcb91', digest: 'a46745e416af7fbf9e5c20a9ea87e0457ab9aa93cd3c61fedde396e29d80c9ce', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/product-content.js', release: '609ded2f4b03ec2bcb91', digest: '3c12c2867e067cae696842c91507758ea4eb8d44de563465d2ec1779e5405999', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/product-page.css', release: '609ded2f4b03ec2bcb91', digest: '445bda9da455a1cdb5ceec1c341d47d76dfcd690e3e4bd426b77ad1c1ebcce65', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/product-page.js', release: '609ded2f4b03ec2bcb91', digest: '27f5ce39aabcf7c4d551dab3331c8f2acd8bfe635e8d4dc19700d63ce12976ee', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/product-paths.js', release: '609ded2f4b03ec2bcb91', digest: 'b7c5a4acbcfd36fd5ddaba6c8d6906057e4be6be7c96f4d565c1d1a7c80ee7d0', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/products-additions.js', release: '609ded2f4b03ec2bcb91', digest: 'dcc5f1aeea54afcfc0c875d835c3c903d1ae09851903dd65960c6d591b05a4f6', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/products.js', release: '609ded2f4b03ec2bcb91', digest: 'b081f878845b2cd6997b8de2631b6fa74b490518187204778486db8dab9fee80', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/receipt.css', release: '609ded2f4b03ec2bcb91', digest: 'f5d19ba9dc505743e7a941d10d7f0a6feaf377f9dea40c9471d7f13319a29a91', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/receipt.js', release: '609ded2f4b03ec2bcb91', digest: '5422bb3417ec6027f82305980899da69f845c90494c5d23f26a7aabb9786cacf', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/shop-preferences.js', release: '609ded2f4b03ec2bcb91', digest: 'c5660f954f1492a4a274102e62271966b99b56396160cda0ed2e6da3fc0e7b7b', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/shop.css', release: '609ded2f4b03ec2bcb91', digest: '51c5f75f819811abb3a078eeef20db0afc12fbe293d148cf36c55fc9645fac9d', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/store.js', release: '609ded2f4b03ec2bcb91', digest: '1b2621067e30e06788d5b3a94e72977ffa97577a7c38f3e360791d96de09e3b9', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/storefront-head.js', release: '609ded2f4b03ec2bcb91', digest: 'ddf5249b22f73dbd44dabc99861575d15701be1629949cae79693acdbd61c51d', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/storefront-navigation.css', release: '609ded2f4b03ec2bcb91', digest: 'df7a850533503e548752be0afcd0caaa57834812a988b9de48f6cf02e459a13f', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/storefront-views.js', release: '609ded2f4b03ec2bcb91', digest: '2615bffa275c076afa6b6d8a54aa82db5440fb98456298051e9edacd86e161c0', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/style.css', release: '609ded2f4b03ec2bcb91', digest: '61820860e01e4dd7519bd49b155edc70d4f7499d745ee4020e32dfa0ce0524af', cache: /immutable/ },
  { origin: retail, path: '/_releases/609ded2f4b03ec2bcb91/consumer-preview/assets/support.css', release: '609ded2f4b03ec2bcb91', digest: '126d7b74137b85f378dbc1caf69d70e24b6c1c98e2d3b8e41a331907f5f586c4', cache: /immutable/ },
  { origin: rota, path: '/_releases/609ded2f4b03ec2bcb91/rota/move-impact.js', release: '609ded2f4b03ec2bcb91', digest: 'a100ada619502ad3b04659b1fa4dbe95daec2a96c38ad3c16a64ac71229adf0f', cache: /immutable/ },
  { origin: rota, path: '/_releases/609ded2f4b03ec2bcb91/rota/prepare-week.js', release: '609ded2f4b03ec2bcb91', digest: '39b0783827b72452e9d3da1610314c0ab6386ff45a13b6aea0e18ea4c6aaf055', cache: /immutable/ },
  { origin: rota, path: '/_releases/609ded2f4b03ec2bcb91/rota/staffing.js', release: '609ded2f4b03ec2bcb91', digest: '8d7e0f31fb766e8a8db96f8cef91a77d737a40c5e7d0a48c986d5794b099f70e', cache: /immutable/ },
  { origin: admin, path: '/_releases/609ded2f4b03ec2bcb91/admin/admin.js', release: '609ded2f4b03ec2bcb91', digest: '0cdd821db0953dbb05919ba07b6e41b5c69ec4b18b320e2d040c043e06cc1294', cache: /immutable/ },
  { origin: admin, path: '/_releases/609ded2f4b03ec2bcb91/admin/wholesale.js', release: '609ded2f4b03ec2bcb91', digest: 'ac5a7a4a05dfe2d01a3eeec9539daecbe09267d47678508349e06f3323651508', cache: /immutable/ },
  { origin: admin, path: '/_releases/609ded2f4b03ec2bcb91/admin/wholesale-invoice-workspace.js', release: '609ded2f4b03ec2bcb91', digest: '71da99f23d130a97196ff2327329f50e809ce30db1a5a15c15ed98e32bc6ef74', cache: /immutable/ },
  { origin: admin, path: '/_releases/609ded2f4b03ec2bcb91/admin/wholesale-invoices.js', release: '609ded2f4b03ec2bcb91', digest: '7a4315e1268b2573384f8a4b59a38563608412bce2ad5b9f9a78986ade697e77', cache: /immutable/ },
  { origin: admin, path: '/_releases/609ded2f4b03ec2bcb91/admin/wholesale-invoices.css', release: '609ded2f4b03ec2bcb91', digest: '8c37a18a35a871de7d0b9e993524f7219de5345f544f9835e2fa861bbb3825ad', cache: /immutable/ },
  { origin: admin, path: '/_releases/609ded2f4b03ec2bcb91/admin/payment-hub-receipts.js', release: '609ded2f4b03ec2bcb91', digest: 'b62d81a26d6f9abc82d96fb1b6a73a2a0b43158b7a16b9abf85ddf504edbc117', cache: /immutable/ },
  { origin: admin, path: '/_releases/609ded2f4b03ec2bcb91/admin/quickbooks.js', release: '609ded2f4b03ec2bcb91', digest: 'ff3f59faf2137e6dbe55efa124b82d92e486befcf2c1907950da03d68b439aa8', cache: /immutable/ },
  { origin: admin, path: '/_releases/609ded2f4b03ec2bcb91/admin/quickbooks-history.js', release: '609ded2f4b03ec2bcb91', digest: '54309bba4fd4f177375780e5309280b7e6a73ab5df03ed415d0c60a1d0181fd0', cache: /immutable/ },
  { origin: admin, path: '/_releases/609ded2f4b03ec2bcb91/admin/quickbooks-history.css', release: '609ded2f4b03ec2bcb91', digest: 'b679356cac017d49f6c2f528dc01876a0f2f91ab1f8aada6a835e6c52c2000d7', cache: /immutable/ },
  { origin: admin, path: '/_releases/609ded2f4b03ec2bcb91/admin/payroll-review.css', release: '609ded2f4b03ec2bcb91', digest: '13fb2429b9bd1d6f6c7ac52d87eb748688a95df3da9cf91f3a856e0f237f5a0d', cache: /immutable/ },
  { origin: admin, path: '/_releases/609ded2f4b03ec2bcb91/admin/wholesale-insights.css', release: '609ded2f4b03ec2bcb91', digest: '807b2b771a2905d253dc00dfd23d03fbba974373cff75a74b396434abead3c7e', cache: /immutable/ },
  { origin: admin, path: '/_releases/609ded2f4b03ec2bcb91/admin/wholesale-insights.js', release: '609ded2f4b03ec2bcb91', digest: 'b1399b031c915cd86adf33c99825cbe26e85fdf0266089527e65446c88f18075', cache: /immutable/ },
  { origin: admin, path: '/_releases/609ded2f4b03ec2bcb91/admin/wholesale-tabs.css', release: '609ded2f4b03ec2bcb91', digest: '1618bef7e632d21a547aecf5d7168a015d8446e7c3c55814fc16cd279d9dec73', cache: /immutable/ },
  { origin: admin, path: '/_releases/609ded2f4b03ec2bcb91/admin/wholesale-tabs.js', release: '609ded2f4b03ec2bcb91', digest: 'a9016857700ea5bdc8f6ddd198ac2199d25ada9bf4fc0a5d8a186c9fa32a1e25', cache: /immutable/ },
  { origin: admin, path: '/_releases/609ded2f4b03ec2bcb91/shared/payroll-review.js', release: '609ded2f4b03ec2bcb91', digest: 'b824dd34878be60e9df354685045fa51438496645446bed67402eaafcdcbf6fd', cache: /immutable/ },
  { origin: admin, path: '/_releases/609ded2f4b03ec2bcb91/admin/crm-account-billing.js', release: '609ded2f4b03ec2bcb91', digest: '6a303c62a5cc9f4fdc944e1ff9cffa1f47b7eb638922c5f6236a5959a00658b5', cache: /immutable/ },
  { origin: admin, path: '/_releases/609ded2f4b03ec2bcb91/admin/payment-hub-allocation.js', release: '609ded2f4b03ec2bcb91', digest: '21fc7133331e797c903f95c2d232d6049a340ff0edb41eb4cd1b73088f5016e0', cache: /immutable/ },
  { origin: admin, path: '/_releases/609ded2f4b03ec2bcb91/admin/quickbooks-history-checks.js', release: '609ded2f4b03ec2bcb91', digest: '9879780e2849f8525281a1654df83fcb677bcf6874fee26990c5cebcfbf46c74', cache: /immutable/ },
  { origin: admin, path: '/_releases/609ded2f4b03ec2bcb91/admin/wholesale-invoice-workflows.js', release: '609ded2f4b03ec2bcb91', digest: '18e05cf62c75872ca37b602f07053b2d8d2e7e3e8da04729f29d483c6fa6a8dd', cache: /immutable/ },
  { origin: admin, path: '/_releases/609ded2f4b03ec2bcb91/admin/admin.css', release: '609ded2f4b03ec2bcb91', digest: '1051f65a8df0052426c86ff087a7ab62a0803c4b8b6eaa52dd04de3b1393c997', cache: /immutable/ },
  { origin: admin, path: '/_releases/609ded2f4b03ec2bcb91/admin/consumer-collection.js', release: '609ded2f4b03ec2bcb91', digest: 'f888ec2bf56dcbacb6a321b36861433d1fe088a5b8d9d2c61b219f430da766d0', cache: /immutable/ },
  { origin: admin, path: '/_releases/609ded2f4b03ec2bcb91/admin/consumer.js', release: '609ded2f4b03ec2bcb91', digest: 'f43f28fe3509b69c1c21c7086286accb593030f8528f411d9b79b38e08b4a4d4', cache: /immutable/ },
  { origin: admin, path: '/_releases/609ded2f4b03ec2bcb91/admin/sickness.js', release: '609ded2f4b03ec2bcb91', digest: '5513bef8d79bcc0275f6f0ca266a74f1f2c01c211368ed2bb90ae21aec53de0c', cache: /immutable/ },
  { origin: admin, path: '/_releases/609ded2f4b03ec2bcb91/admin/sickness.css', release: '609ded2f4b03ec2bcb91', digest: 'dd5def1418c6c7ce1d2a7a72f7d17e84ac82cb737dc92f0211858570110cee9e', cache: /immutable/ },
  { origin: admin, path: '/_releases/609ded2f4b03ec2bcb91/admin/wholesale-shipping.js', release: '609ded2f4b03ec2bcb91', digest: 'c5f50b23d6787eff3708afc281cc1a386bb6cf1f9444d7704de18e7c91e287d0', cache: /immutable/ },
  { origin: admin, path: '/_releases/609ded2f4b03ec2bcb91/admin/wholesale-workspace.css', release: '609ded2f4b03ec2bcb91', digest: '29402368c8aba8ea0ff5f13154f1edb9e79d894aa5a5bd6a23c2a0ed1755dc60', cache: /immutable/ },
  { origin: admin, path: '/_releases/609ded2f4b03ec2bcb91/admin/workspace-team.css', release: '609ded2f4b03ec2bcb91', digest: '55a885e8c77a88133d1e985640e9c3d0f768680644ab4d5eaf9a51f026c6a4b9', cache: /immutable/ },
  { origin: admin, path: '/_releases/609ded2f4b03ec2bcb91/shared/workspace-theme.css', release: '609ded2f4b03ec2bcb91', digest: '0aef28aa3e819687ee8d147914b6bcf5379f10f7ffcccf84079de794ea916587', cache: /immutable/ },
  { origin: staff, path: '/_releases/609ded2f4b03ec2bcb91/diary/core.js', release: '609ded2f4b03ec2bcb91', digest: '7128736c3abe8546851ddf58417bb2d7125cfdc2663410f3566aacd3d86d5e31', cache: /immutable/ },
  { origin: staff, path: '/_releases/609ded2f4b03ec2bcb91/diary/setup.js', release: '609ded2f4b03ec2bcb91', digest: 'dd139a320146d1fb95476946051d672cf6107ad233e471a9c3e418b4215098a1', cache: /immutable/ },
  { origin: staff, path: '/_releases/609ded2f4b03ec2bcb91/diary/start.js', release: '609ded2f4b03ec2bcb91', digest: '52ed877415cb9aea7bcab976ef3cbbc3580c944c1966a672143266ad56861aaa', cache: /immutable/ },
  { origin: staff, path: '/_releases/609ded2f4b03ec2bcb91/diary/today.js', release: '609ded2f4b03ec2bcb91', digest: 'df3c691eba29c8940c5b48113e815f4eba22c40999f51a46b056a68c0e9af844', cache: /immutable/ },
  { origin: staff, path: '/_releases/609ded2f4b03ec2bcb91/diary/week.js', release: '609ded2f4b03ec2bcb91', digest: 'dcd7565cbc0e1d0682b713445fac8aac46db69a5a3fee3b039552e4b70b3404a', cache: /immutable/ },
  { origin: staff, path: '/_releases/609ded2f4b03ec2bcb91/diary/workspace-refinements.css', release: '609ded2f4b03ec2bcb91', digest: '309c07e1779b7ec507606d820c212162da99a89b340e5a38fcbfe46087e20bae', cache: /immutable/ },
  { origin: staff, path: '/_releases/609ded2f4b03ec2bcb91/orders/orders.js', release: '609ded2f4b03ec2bcb91', digest: 'b153f8cd7dce3d04e014333dc9acc88b9b1e8612d7971f3956421b271c0f94e4', cache: /immutable/ },
  { origin: staff, path: '/_releases/609ded2f4b03ec2bcb91/orders/orders.css', release: '609ded2f4b03ec2bcb91', digest: '94e1460a044c2299931c9e902e14bba11d117fb500010ffdd092498bc52d5c06', cache: /immutable/ },
  { origin: staff, path: '/_releases/609ded2f4b03ec2bcb91/shared/wholesale-preparation.css', release: '609ded2f4b03ec2bcb91', digest: '50a4b0d7963f72230185b8a79fbe8dddba1b25bb8682275bd80f018a437dc01a', cache: /immutable/ },
  { origin: rota, path: '/_releases/609ded2f4b03ec2bcb91/rota/rota.js', release: '609ded2f4b03ec2bcb91', digest: '3653a6db724a07fe06e2ec55f993c0177a2ee42fa1a4ebceb51484c2e8a3a56d', cache: /immutable/ },
  { origin: rota, path: '/_releases/609ded2f4b03ec2bcb91/rota/rota.css', release: '609ded2f4b03ec2bcb91', digest: 'a5bc9aade67e7f5a77c4b958b910b353afe8308c7e2d04c1645ae461b492f6a8', cache: /immutable/ },
  { origin: rota, path: '/_releases/609ded2f4b03ec2bcb91/rota/leave.css', release: '609ded2f4b03ec2bcb91', digest: 'a484f93b23567bc82483adf43cea0805e8576445301a17137cfaee65fd16aa2f', cache: /immutable/ },
  { origin: staff, path: '/_releases/609ded2f4b03ec2bcb91/diary/shell.js', release: '609ded2f4b03ec2bcb91', digest: 'de6e34bb12a72f5b603f93c60947d13d38950d54114c3ae5f9ed425cf2f3260c', cache: /immutable/ },
  { origin: staff, path: '/_releases/609ded2f4b03ec2bcb91/orders/account.css', release: '609ded2f4b03ec2bcb91', digest: 'd72036bf3a240bb36a6bb5e569f0eed9f54c7db436762bd3082a190f4c400325', cache: /immutable/ },
  { origin: staff, path: '/_releases/609ded2f4b03ec2bcb91/shared/staff-navigation.css', release: '609ded2f4b03ec2bcb91', digest: '1021f425a0e801f15b78f0917e48bde52bedee311782254d3c6f1940d59c608c', cache: /immutable/ },
  { origin: staff, path: '/_releases/609ded2f4b03ec2bcb91/shared/staff-navigation.js', release: '609ded2f4b03ec2bcb91', digest: '77c888ec2951d0e4b22f0e4ea2e604866b456e420500b5dc94ebca57b98e492c', cache: /immutable/ },
  { origin: staff, path: '/_releases/609ded2f4b03ec2bcb91/shared/workspace-theme.css', release: '609ded2f4b03ec2bcb91', digest: '0aef28aa3e819687ee8d147914b6bcf5379f10f7ffcccf84079de794ea916587', cache: /immutable/ },
  { origin: rota, path: '/_releases/609ded2f4b03ec2bcb91/rota/planner.css', release: '609ded2f4b03ec2bcb91', digest: 'dde042f4ea2acfee65b996e742526f8975a555abe852cd0350ada4f29ee9e2ed', cache: /immutable/ },
  { origin: rota, path: '/_releases/609ded2f4b03ec2bcb91/rota/planner.js', release: '609ded2f4b03ec2bcb91', digest: 'fe2fcea0f3fd84953c8cc3ff7648e0ee6a7acd25fedb97ed6c7f9d765b6904e1', cache: /immutable/ },
  { origin: rota, path: '/_releases/609ded2f4b03ec2bcb91/rota/leave.js', release: '609ded2f4b03ec2bcb91', digest: '92d49e6d3a7a0a436dba7bd4dd0cd001995f6276555f176f3c3f34dda9a2dbfe', cache: /immutable/ },
  { origin: rota, path: '/_releases/609ded2f4b03ec2bcb91/rota/sickness.css', release: '609ded2f4b03ec2bcb91', digest: '8b8d6c432324551814332df3398b0ebc2d3d2dd5749d2bb11ab5582f32c54b6b', cache: /immutable/ },
  { origin: admin, path: '/_releases/609ded2f4b03ec2bcb91/admin/overview.css', release: '609ded2f4b03ec2bcb91', digest: 'd162d0606363b5cc2ed517e536b47cf2104dd5b58604a3938bd7f13d8db6e5f8', cache: /immutable/ },
  { origin: admin, path: '/_releases/609ded2f4b03ec2bcb91/admin/overview.js', release: '609ded2f4b03ec2bcb91', digest: '01f1e27c8a1705af35b66eb0a243beae36b2b5d36c36121ef810cc784f0f2cfb', cache: /immutable/ },
  { origin: admin, path: '/_releases/609ded2f4b03ec2bcb91/admin/settings.css', release: '609ded2f4b03ec2bcb91', digest: '8cca7101a16722f81b4c2fd1b0330336a492a5242ce8f6dc0f6f822385bd9419', cache: /immutable/ },
  { origin: admin, path: '/_releases/609ded2f4b03ec2bcb91/admin/settings.js', release: '609ded2f4b03ec2bcb91', digest: 'c7b00f3cca13d95d0872bd37087f9f43a4a11a354cf5d79bfa34c73c784ce286', cache: /immutable/ },
  { origin: admin, path: '/_releases/609ded2f4b03ec2bcb91/admin/consumer-editor.js', release: '609ded2f4b03ec2bcb91', digest: '0e9cc487bbf8cdeb2550aec69378e6a8e3ddcb3d3918daeb073fd5fec1b7208b', cache: /immutable/ },
  { origin: admin, path: '/_releases/609ded2f4b03ec2bcb91/admin/royal-mail-checks.js', release: '609ded2f4b03ec2bcb91', digest: 'cec7369ff3bbb6e6c1258ef4a02ed26faac247af338c910d10f285686aec54b8', cache: /immutable/ },
  { origin: staff, path: '/_releases/609ded2f4b03ec2bcb91/claude-shim.js', release: '609ded2f4b03ec2bcb91', digest: '19d6ed438376bb30773a0713cd2e2b3244613494d988279fc19136419fbc6439', cache: /immutable/ },
  { origin: trade, path: '/_releases/609ded2f4b03ec2bcb91/wholesale/wholesale.js', release: '609ded2f4b03ec2bcb91', digest: 'bcd1d9bceefeb6aa51d7795d63cde8d9a36f98aaa6e5ee7bf84a2c0d46b4870e', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/account-head.js', release: '2c835d08a2523a40ef53', digest: 'e396dfcd05da9ed0acc91400583db0188be681bc1485478cce79b6674158de91', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/account-page.js', release: '2c835d08a2523a40ef53', digest: '4765eea6a214454e93ffd93aef5fbe699b48e3c62661129c6c8777660c8ad77a', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/account-store.js', release: '2c835d08a2523a40ef53', digest: 'f832ff3747fb2ee5780e51adc6172f4ecc9cbb02c6519fb73206de3ad7b727fc', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/account.css', release: '2c835d08a2523a40ef53', digest: '2cd29833b5bb44db700bdb9db8dc57acc499d91c3d155e19cb2b6713cdd41759', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/account.js', release: '2c835d08a2523a40ef53', digest: '28baa47c7df0c2a0e58c6a3e7870a31f7c8691cc3d675c3791eb576fb200fa9e', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/app.js', release: '2c835d08a2523a40ef53', digest: '84ef7f2eb4f000fbae48415aa3c0a8a6772320b67515539b7531e8158344788d', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/availability.js', release: '2c835d08a2523a40ef53', digest: '0a3976935347b39cb630a23491cc63aab2cd456810fe8fc208ce89b1b60b76dc', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/beta-orders.js', release: '2c835d08a2523a40ef53', digest: 'c7e1a68a5a61d6b103622a4320ede9536418b5676ccabbfc23683c0fdf31fee9', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/checkout-motion.css', release: '2c835d08a2523a40ef53', digest: 'c63184dfe75c99ab65080f5b6a6c3e539ee7cd2edb848212880c22fb74ff2c3c', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/checkout-motion.js', release: '2c835d08a2523a40ef53', digest: 'c809e0d66b14835785bf439bb55147f09aada235fd90101d323873faa39a3f9b', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/checkout-page.js', release: '2c835d08a2523a40ef53', digest: '2d700264cefba1583557ff008504ba0bd4a5c7a57abfa37b7d7e9eb0bd827c2d', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/checkout.css', release: '2c835d08a2523a40ef53', digest: '1d41d856d35d79ae9d7fb5776425d7fc5e896b0403ff6c91af1ad1abdb994d99', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/checkout.js', release: '2c835d08a2523a40ef53', digest: 'aaa7165552014edd4ee388189a9cee399609ba90b86dad71135bc75922bc908b', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/coffee-filters.js', release: '2c835d08a2523a40ef53', digest: '24480c0cdf1b0b3ec7691e505e77172356fcaafb1838b188bfd7712425f59bc8', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/collection.js', release: '2c835d08a2523a40ef53', digest: '79de352485026d8e161b04ed80eed7648ff13a781fc9d1e0720e5bb1fa4b959b', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/contact.js', release: '2c835d08a2523a40ef53', digest: '741e6a2004cc72aa5e02e1191fb71ea33e2ade28b33dcb8efd6a942bc7c8d932', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/editor-inventory.js', release: '2c835d08a2523a40ef53', digest: '3f3324c48c9e801c0229c53e9b8b9eef38d94388968bd7ba2182bf68fdf9470d', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/editor-layout.js', release: '2c835d08a2523a40ef53', digest: 'b33394aff18499bb94b4a70753eb888dd25d5073b6787aadf2873b0d39c958df', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/editor-model.js', release: '2c835d08a2523a40ef53', digest: 'b0c89aec3d9cc036ec2ff77cec1e75c07844a8389b71c0e713a8c8b7d80c1ce2', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/editor-photo-url.js', release: '2c835d08a2523a40ef53', digest: '3e48b731edf58ca1241546462da08845cc1239d869ae113714bc07d6f721898e', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/editor-presentation.js', release: '2c835d08a2523a40ef53', digest: '3e2cf9c850edc2d297ae00104e14927cc89cc4b517f23fc86db150d477b0faac', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/editor-render.css', release: '2c835d08a2523a40ef53', digest: 'e6fd7dd93206bd5ab95054c808516f683a4eba1d2c2cd85a72d871fd697f42e7', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/editor-render.js', release: '2c835d08a2523a40ef53', digest: '8ff7642f70f2a58a46920e9664ea70eff982ce745773e1530381a95e24d49653', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/editor-seo.js', release: '2c835d08a2523a40ef53', digest: 'eff46faa0c27b2109c6be6b77040bc2915a035166d4a257764566dbb21f197d5', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/editor-shop-widgets.js', release: '2c835d08a2523a40ef53', digest: 'f83c2668c8c0dda221eff6afd19ad189eb56c6e06c4a499a619edfb9d9f11136', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/editor-text.js', release: '2c835d08a2523a40ef53', digest: '581b9d1fb75e5c72eb9420e433902f4511e213013e4b80619fab0c2c2992a5b0', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/editorial.css', release: '2c835d08a2523a40ef53', digest: 'd94fe859f6656ce5342b35a3615d8856bf91d79f4ceff82a5df9e4b04b2ec927', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/finder.js', release: '2c835d08a2523a40ef53', digest: '7e0de8876072d4344880b08affe950bb76fa8c2ad9be0717f38f04e6cabe7b2f', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/home.css', release: '2c835d08a2523a40ef53', digest: '3bedaa8768ed4b7da358976814f18ba5cbe61e944f4e8988357a770e59ab347a', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/home.js', release: '2c835d08a2523a40ef53', digest: 'b8f6f193a9c4a975f31c69a71593d47b20e0e76c4c0db9d794be2dcde7d4a532', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/html.js', release: '2c835d08a2523a40ef53', digest: '10285239af1f117dee8edaf73cb105817282c3e297c5921fd2fd533d890b25d0', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/norwich-city.js', release: '2c835d08a2523a40ef53', digest: '0784be81d28cf543d90746774773781adf88bf5b6a9870e7b2fc79f6fde4f165', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/norwich-home.css', release: '2c835d08a2523a40ef53', digest: '249f7a803b58d5892f7960701b414016fea78dcad4745ae19a9fdfbfc0307475', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/norwich-home.js', release: '2c835d08a2523a40ef53', digest: '9b86ca65f879ee33a7599a8586d9c752200382e27690865b1f49cebb99d02843', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/norwich-pages.css', release: '2c835d08a2523a40ef53', digest: '27c251582f84d8f88e9b9191ff3576e2dc487454552d457d0ced7288ab4d1e6b', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/norwich-pages.js', release: '2c835d08a2523a40ef53', digest: 'feb3ae6183df2e5c9dd4fb261aa34fa6617df3d9621db56938cfccb046f5901f', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/norwich-shop.css', release: '2c835d08a2523a40ef53', digest: '8b59b34cf75267cf900e7f15825b6c1de080a5d17792f5b2852055f2198459b4', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/norwich-shop.js', release: '2c835d08a2523a40ef53', digest: '8b88b222c0faaa460daa686c647fca55bd372cec0374b70a7df0e49bb9c3327e', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/norwich.css', release: '2c835d08a2523a40ef53', digest: '55804cfd20b41e7b591184103282330a4632a6a58a9466204fb35efd83dbd823', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/order-confirmation.css', release: '2c835d08a2523a40ef53', digest: '60a039b3423f9ccd78105615d053fe219bfea895e7540c7461e7f57344ed00db', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/order-confirmation.js', release: '2c835d08a2523a40ef53', digest: '819d1e031e3d0c563cc29b82b4a96b36412fe295c1a935121d0b3e8079971967', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/pages.css', release: '2c835d08a2523a40ef53', digest: 'a46745e416af7fbf9e5c20a9ea87e0457ab9aa93cd3c61fedde396e29d80c9ce', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/product-content.js', release: '2c835d08a2523a40ef53', digest: '3c12c2867e067cae696842c91507758ea4eb8d44de563465d2ec1779e5405999', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/product-page.css', release: '2c835d08a2523a40ef53', digest: 'a8bd34d06d4ea9a770cf638fd9b91bf3674904e2fa3061617f7a688033dc9f7f', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/product-page.js', release: '2c835d08a2523a40ef53', digest: 'f4acb4252905e2a608225234dadfe452816854d2296393b77228133ea7b195a0', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/product-paths.js', release: '2c835d08a2523a40ef53', digest: 'b7c5a4acbcfd36fd5ddaba6c8d6906057e4be6be7c96f4d565c1d1a7c80ee7d0', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/products-additions.js', release: '2c835d08a2523a40ef53', digest: 'dcc5f1aeea54afcfc0c875d835c3c903d1ae09851903dd65960c6d591b05a4f6', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/products.js', release: '2c835d08a2523a40ef53', digest: 'b081f878845b2cd6997b8de2631b6fa74b490518187204778486db8dab9fee80', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/receipt.css', release: '2c835d08a2523a40ef53', digest: 'f5d19ba9dc505743e7a941d10d7f0a6feaf377f9dea40c9471d7f13319a29a91', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/receipt.js', release: '2c835d08a2523a40ef53', digest: '5422bb3417ec6027f82305980899da69f845c90494c5d23f26a7aabb9786cacf', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/shop-preferences.js', release: '2c835d08a2523a40ef53', digest: 'c5660f954f1492a4a274102e62271966b99b56396160cda0ed2e6da3fc0e7b7b', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/shop.css', release: '2c835d08a2523a40ef53', digest: '51c5f75f819811abb3a078eeef20db0afc12fbe293d148cf36c55fc9645fac9d', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/store.js', release: '2c835d08a2523a40ef53', digest: '1b2621067e30e06788d5b3a94e72977ffa97577a7c38f3e360791d96de09e3b9', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/storefront-head.js', release: '2c835d08a2523a40ef53', digest: '5ddb62bcb52cc89ee2df7cafee84c28c1dcd11fd0306c51bd37cb6c45f26c787', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/storefront-navigation.css', release: '2c835d08a2523a40ef53', digest: '80818ceb644331f8f0605d4c947d094f7a12dcc990bcc1b410a5ba53f239fbb4', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/storefront-views.js', release: '2c835d08a2523a40ef53', digest: '2615bffa275c076afa6b6d8a54aa82db5440fb98456298051e9edacd86e161c0', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/style.css', release: '2c835d08a2523a40ef53', digest: '61820860e01e4dd7519bd49b155edc70d4f7499d745ee4020e32dfa0ce0524af', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/support.css', release: '2c835d08a2523a40ef53', digest: '126d7b74137b85f378dbc1caf69d70e24b6c1c98e2d3b8e41a331907f5f586c4', cache: /immutable/ },
  { origin: rota, path: '/_releases/2c835d08a2523a40ef53/rota/move-impact.js', release: '2c835d08a2523a40ef53', digest: 'a100ada619502ad3b04659b1fa4dbe95daec2a96c38ad3c16a64ac71229adf0f', cache: /immutable/ },
  { origin: rota, path: '/_releases/2c835d08a2523a40ef53/rota/prepare-week.js', release: '2c835d08a2523a40ef53', digest: '39b0783827b72452e9d3da1610314c0ab6386ff45a13b6aea0e18ea4c6aaf055', cache: /immutable/ },
  { origin: rota, path: '/_releases/2c835d08a2523a40ef53/rota/staffing.js', release: '2c835d08a2523a40ef53', digest: '8d7e0f31fb766e8a8db96f8cef91a77d737a40c5e7d0a48c986d5794b099f70e', cache: /immutable/ },
  { origin: admin, path: '/_releases/2c835d08a2523a40ef53/admin/admin.js', release: '2c835d08a2523a40ef53', digest: '0cdd821db0953dbb05919ba07b6e41b5c69ec4b18b320e2d040c043e06cc1294', cache: /immutable/ },
  { origin: admin, path: '/_releases/52518a77a8fa7b23cfc0/admin/admin.js', release: '2c835d08a2523a40ef53', digest: '0cdd821db0953dbb05919ba07b6e41b5c69ec4b18b320e2d040c043e06cc1294', cache: /immutable/ },
  { origin: admin, path: '/_releases/2c835d08a2523a40ef53/admin/wholesale.js', release: '2c835d08a2523a40ef53', digest: 'ac5a7a4a05dfe2d01a3eeec9539daecbe09267d47678508349e06f3323651508', cache: /immutable/ },
  { origin: admin, path: '/_releases/2c835d08a2523a40ef53/admin/wholesale-invoice-workspace.js', release: '2c835d08a2523a40ef53', digest: '71da99f23d130a97196ff2327329f50e809ce30db1a5a15c15ed98e32bc6ef74', cache: /immutable/ },
  { origin: admin, path: '/_releases/2c835d08a2523a40ef53/admin/wholesale-invoices.js', release: '2c835d08a2523a40ef53', digest: '7a4315e1268b2573384f8a4b59a38563608412bce2ad5b9f9a78986ade697e77', cache: /immutable/ },
  { origin: admin, path: '/_releases/2c835d08a2523a40ef53/admin/wholesale-invoices.css', release: '2c835d08a2523a40ef53', digest: '8c37a18a35a871de7d0b9e993524f7219de5345f544f9835e2fa861bbb3825ad', cache: /immutable/ },
  { origin: admin, path: '/_releases/a7dc723585c34f5139fc/admin/wholesale-invoices.css', release: '2c835d08a2523a40ef53', digest: '8c37a18a35a871de7d0b9e993524f7219de5345f544f9835e2fa861bbb3825ad', cache: /immutable/ },
  { origin: admin, path: '/_releases/2c835d08a2523a40ef53/admin/payment-hub-receipts.js', release: '2c835d08a2523a40ef53', digest: 'b62d81a26d6f9abc82d96fb1b6a73a2a0b43158b7a16b9abf85ddf504edbc117', cache: /immutable/ },
  { origin: admin, path: '/_releases/2c835d08a2523a40ef53/admin/quickbooks.js', release: '2c835d08a2523a40ef53', digest: 'ff3f59faf2137e6dbe55efa124b82d92e486befcf2c1907950da03d68b439aa8', cache: /immutable/ },
  { origin: admin, path: '/_releases/2c835d08a2523a40ef53/admin/quickbooks-history.js', release: '2c835d08a2523a40ef53', digest: '54309bba4fd4f177375780e5309280b7e6a73ab5df03ed415d0c60a1d0181fd0', cache: /immutable/ },
  { origin: admin, path: '/_releases/2c835d08a2523a40ef53/admin/quickbooks-history.css', release: '2c835d08a2523a40ef53', digest: 'b679356cac017d49f6c2f528dc01876a0f2f91ab1f8aada6a835e6c52c2000d7', cache: /immutable/ },
  { origin: admin, path: '/_releases/2c835d08a2523a40ef53/admin/payroll-review.css', release: '2c835d08a2523a40ef53', digest: '13fb2429b9bd1d6f6c7ac52d87eb748688a95df3da9cf91f3a856e0f237f5a0d', cache: /immutable/ },
  { origin: admin, path: '/_releases/2c835d08a2523a40ef53/admin/wholesale-insights.css', release: '2c835d08a2523a40ef53', digest: '807b2b771a2905d253dc00dfd23d03fbba974373cff75a74b396434abead3c7e', cache: /immutable/ },
  { origin: admin, path: '/_releases/aef502f31058b87a2236/admin/wholesale-insights.css', release: '2c835d08a2523a40ef53', digest: '807b2b771a2905d253dc00dfd23d03fbba974373cff75a74b396434abead3c7e', cache: /immutable/ },
  { origin: admin, path: '/_releases/2c835d08a2523a40ef53/admin/wholesale-insights.js', release: '2c835d08a2523a40ef53', digest: '262147e00414f886a77ed10c97b34de14cd4fff7a571d50bc39b8beaedf5f623', cache: /immutable/ },
  { origin: admin, path: '/_releases/2c835d08a2523a40ef53/admin/wholesale-tabs.css', release: '2c835d08a2523a40ef53', digest: '1618bef7e632d21a547aecf5d7168a015d8446e7c3c55814fc16cd279d9dec73', cache: /immutable/ },
  { origin: admin, path: '/_releases/2c835d08a2523a40ef53/admin/wholesale-tabs.js', release: '2c835d08a2523a40ef53', digest: 'a9016857700ea5bdc8f6ddd198ac2199d25ada9bf4fc0a5d8a186c9fa32a1e25', cache: /immutable/ },
  { origin: admin, path: '/_releases/2c835d08a2523a40ef53/shared/payroll-review.js', release: '2c835d08a2523a40ef53', digest: 'b824dd34878be60e9df354685045fa51438496645446bed67402eaafcdcbf6fd', cache: /immutable/ },
  { origin: admin, path: '/_releases/2c835d08a2523a40ef53/admin/crm-account-billing.js', release: '2c835d08a2523a40ef53', digest: '6a303c62a5cc9f4fdc944e1ff9cffa1f47b7eb638922c5f6236a5959a00658b5', cache: /immutable/ },
  { origin: admin, path: '/_releases/2c835d08a2523a40ef53/admin/payment-hub-allocation.js', release: '2c835d08a2523a40ef53', digest: '21fc7133331e797c903f95c2d232d6049a340ff0edb41eb4cd1b73088f5016e0', cache: /immutable/ },
  { origin: admin, path: '/_releases/2c835d08a2523a40ef53/admin/quickbooks-history-checks.js', release: '2c835d08a2523a40ef53', digest: '9879780e2849f8525281a1654df83fcb677bcf6874fee26990c5cebcfbf46c74', cache: /immutable/ },
  { origin: admin, path: '/_releases/2c835d08a2523a40ef53/admin/wholesale-invoice-workflows.js', release: '2c835d08a2523a40ef53', digest: '18e05cf62c75872ca37b602f07053b2d8d2e7e3e8da04729f29d483c6fa6a8dd', cache: /immutable/ },
  { origin: admin, path: '/_releases/2c835d08a2523a40ef53/admin/admin.css', release: '2c835d08a2523a40ef53', digest: '1051f65a8df0052426c86ff087a7ab62a0803c4b8b6eaa52dd04de3b1393c997', cache: /immutable/ },
  { origin: admin, path: '/_releases/4f8f7caf8f6f937e5b35/admin/admin.css', release: '2c835d08a2523a40ef53', digest: '1051f65a8df0052426c86ff087a7ab62a0803c4b8b6eaa52dd04de3b1393c997', cache: /immutable/ },
  { origin: admin, path: '/_releases/2c835d08a2523a40ef53/admin/consumer-collection.js', release: '2c835d08a2523a40ef53', digest: 'f888ec2bf56dcbacb6a321b36861433d1fe088a5b8d9d2c61b219f430da766d0', cache: /immutable/ },
  { origin: admin, path: '/_releases/2c835d08a2523a40ef53/admin/consumer.js', release: '2c835d08a2523a40ef53', digest: 'f43f28fe3509b69c1c21c7086286accb593030f8528f411d9b79b38e08b4a4d4', cache: /immutable/ },
  { origin: admin, path: '/_releases/2c835d08a2523a40ef53/admin/sickness.js', release: '2c835d08a2523a40ef53', digest: '5513bef8d79bcc0275f6f0ca266a74f1f2c01c211368ed2bb90ae21aec53de0c', cache: /immutable/ },
  { origin: admin, path: '/_releases/2c835d08a2523a40ef53/admin/sickness.css', release: '2c835d08a2523a40ef53', digest: 'dd5def1418c6c7ce1d2a7a72f7d17e84ac82cb737dc92f0211858570110cee9e', cache: /immutable/ },
  { origin: admin, path: '/_releases/2c835d08a2523a40ef53/admin/wholesale-shipping.js', release: '2c835d08a2523a40ef53', digest: 'c5f50b23d6787eff3708afc281cc1a386bb6cf1f9444d7704de18e7c91e287d0', cache: /immutable/ },
  { origin: admin, path: '/_releases/2c835d08a2523a40ef53/admin/wholesale-workspace.css', release: '2c835d08a2523a40ef53', digest: '29402368c8aba8ea0ff5f13154f1edb9e79d894aa5a5bd6a23c2a0ed1755dc60', cache: /immutable/ },
  { origin: admin, path: '/_releases/2c835d08a2523a40ef53/admin/workspace-team.css', release: '2c835d08a2523a40ef53', digest: '55a885e8c77a88133d1e985640e9c3d0f768680644ab4d5eaf9a51f026c6a4b9', cache: /immutable/ },
  { origin: admin, path: '/_releases/2c835d08a2523a40ef53/shared/workspace-theme.css', release: '2c835d08a2523a40ef53', digest: '0aef28aa3e819687ee8d147914b6bcf5379f10f7ffcccf84079de794ea916587', cache: /immutable/ },
  { origin: staff, path: '/_releases/2c835d08a2523a40ef53/diary/core.js', release: '2c835d08a2523a40ef53', digest: '7128736c3abe8546851ddf58417bb2d7125cfdc2663410f3566aacd3d86d5e31', cache: /immutable/ },
  { origin: staff, path: '/_releases/2c835d08a2523a40ef53/diary/setup.js', release: '2c835d08a2523a40ef53', digest: 'dd139a320146d1fb95476946051d672cf6107ad233e471a9c3e418b4215098a1', cache: /immutable/ },
  { origin: staff, path: '/_releases/2c835d08a2523a40ef53/diary/start.js', release: '2c835d08a2523a40ef53', digest: '52ed877415cb9aea7bcab976ef3cbbc3580c944c1966a672143266ad56861aaa', cache: /immutable/ },
  { origin: staff, path: '/_releases/2c835d08a2523a40ef53/diary/today.js', release: '2c835d08a2523a40ef53', digest: 'df3c691eba29c8940c5b48113e815f4eba22c40999f51a46b056a68c0e9af844', cache: /immutable/ },
  { origin: staff, path: '/_releases/d046cca82faccc97a632/diary/today.js', release: '2c835d08a2523a40ef53', digest: 'df3c691eba29c8940c5b48113e815f4eba22c40999f51a46b056a68c0e9af844', cache: /immutable/ },
  { origin: staff, path: '/_releases/2c835d08a2523a40ef53/diary/week.js', release: '2c835d08a2523a40ef53', digest: 'dcd7565cbc0e1d0682b713445fac8aac46db69a5a3fee3b039552e4b70b3404a', cache: /immutable/ },
  { origin: staff, path: '/_releases/2c835d08a2523a40ef53/diary/workspace-refinements.css', release: '2c835d08a2523a40ef53', digest: '309c07e1779b7ec507606d820c212162da99a89b340e5a38fcbfe46087e20bae', cache: /immutable/ },
  { origin: staff, path: '/_releases/2c835d08a2523a40ef53/orders/orders.js', release: '2c835d08a2523a40ef53', digest: 'b153f8cd7dce3d04e014333dc9acc88b9b1e8612d7971f3956421b271c0f94e4', cache: /immutable/ },
  { origin: staff, path: '/_releases/2c835d08a2523a40ef53/orders/orders.css', release: '2c835d08a2523a40ef53', digest: '94e1460a044c2299931c9e902e14bba11d117fb500010ffdd092498bc52d5c06', cache: /immutable/ },
  { origin: staff, path: '/_releases/2c835d08a2523a40ef53/shared/wholesale-preparation.css', release: '2c835d08a2523a40ef53', digest: '50a4b0d7963f72230185b8a79fbe8dddba1b25bb8682275bd80f018a437dc01a', cache: /immutable/ },
  { origin: rota, path: '/_releases/2c835d08a2523a40ef53/rota/rota.js', release: '2c835d08a2523a40ef53', digest: '3653a6db724a07fe06e2ec55f993c0177a2ee42fa1a4ebceb51484c2e8a3a56d', cache: /immutable/ },
  { origin: rota, path: '/_releases/2c835d08a2523a40ef53/rota/rota.css', release: '2c835d08a2523a40ef53', digest: 'a5bc9aade67e7f5a77c4b958b910b353afe8308c7e2d04c1645ae461b492f6a8', cache: /immutable/ },
  { origin: rota, path: '/_releases/2c835d08a2523a40ef53/rota/leave.css', release: '2c835d08a2523a40ef53', digest: 'a484f93b23567bc82483adf43cea0805e8576445301a17137cfaee65fd16aa2f', cache: /immutable/ },
  { origin: staff, path: '/_releases/2c835d08a2523a40ef53/diary/shell.js', release: '2c835d08a2523a40ef53', digest: 'de6e34bb12a72f5b603f93c60947d13d38950d54114c3ae5f9ed425cf2f3260c', cache: /immutable/ },
  { origin: staff, path: '/_releases/2c835d08a2523a40ef53/orders/account.css', release: '2c835d08a2523a40ef53', digest: 'd72036bf3a240bb36a6bb5e569f0eed9f54c7db436762bd3082a190f4c400325', cache: /immutable/ },
  { origin: staff, path: '/_releases/2c835d08a2523a40ef53/shared/staff-navigation.css', release: '2c835d08a2523a40ef53', digest: '1021f425a0e801f15b78f0917e48bde52bedee311782254d3c6f1940d59c608c', cache: /immutable/ },
  { origin: staff, path: '/_releases/2c835d08a2523a40ef53/shared/staff-navigation.js', release: '2c835d08a2523a40ef53', digest: '77c888ec2951d0e4b22f0e4ea2e604866b456e420500b5dc94ebca57b98e492c', cache: /immutable/ },
  { origin: staff, path: '/_releases/2c835d08a2523a40ef53/shared/workspace-theme.css', release: '2c835d08a2523a40ef53', digest: '0aef28aa3e819687ee8d147914b6bcf5379f10f7ffcccf84079de794ea916587', cache: /immutable/ },
  { origin: rota, path: '/_releases/2c835d08a2523a40ef53/rota/planner.css', release: '2c835d08a2523a40ef53', digest: 'dde042f4ea2acfee65b996e742526f8975a555abe852cd0350ada4f29ee9e2ed', cache: /immutable/ },
  { origin: rota, path: '/_releases/08881cf7d62961b591c0/rota/planner.css', release: '2c835d08a2523a40ef53', digest: 'dde042f4ea2acfee65b996e742526f8975a555abe852cd0350ada4f29ee9e2ed', cache: /immutable/ },
  { origin: rota, path: '/_releases/2c835d08a2523a40ef53/rota/planner.js', release: '2c835d08a2523a40ef53', digest: 'fe2fcea0f3fd84953c8cc3ff7648e0ee6a7acd25fedb97ed6c7f9d765b6904e1', cache: /immutable/ },
  { origin: rota, path: '/_releases/2c835d08a2523a40ef53/rota/leave.js', release: '2c835d08a2523a40ef53', digest: '92d49e6d3a7a0a436dba7bd4dd0cd001995f6276555f176f3c3f34dda9a2dbfe', cache: /immutable/ },
  { origin: rota, path: '/_releases/2c835d08a2523a40ef53/rota/sickness.css', release: '2c835d08a2523a40ef53', digest: '8b8d6c432324551814332df3398b0ebc2d3d2dd5749d2bb11ab5582f32c54b6b', cache: /immutable/ },
  { origin: admin, path: '/_releases/2c835d08a2523a40ef53/admin/overview.css', release: '2c835d08a2523a40ef53', digest: 'd162d0606363b5cc2ed517e536b47cf2104dd5b58604a3938bd7f13d8db6e5f8', cache: /immutable/ },
  { origin: admin, path: '/_releases/7419a199bc3d3bc06bff/admin/overview.css', release: '2c835d08a2523a40ef53', digest: 'd162d0606363b5cc2ed517e536b47cf2104dd5b58604a3938bd7f13d8db6e5f8', cache: /immutable/ },
  { origin: admin, path: '/_releases/2c835d08a2523a40ef53/admin/overview.js', release: '2c835d08a2523a40ef53', digest: '01f1e27c8a1705af35b66eb0a243beae36b2b5d36c36121ef810cc784f0f2cfb', cache: /immutable/ },
  { origin: admin, path: '/_releases/2c835d08a2523a40ef53/admin/settings.css', release: '2c835d08a2523a40ef53', digest: '8cca7101a16722f81b4c2fd1b0330336a492a5242ce8f6dc0f6f822385bd9419', cache: /immutable/ },
  { origin: admin, path: '/_releases/2c835d08a2523a40ef53/admin/settings.js', release: '2c835d08a2523a40ef53', digest: 'c7b00f3cca13d95d0872bd37087f9f43a4a11a354cf5d79bfa34c73c784ce286', cache: /immutable/ },
  { origin: admin, path: '/_releases/2c835d08a2523a40ef53/admin/consumer-editor.js', release: '2c835d08a2523a40ef53', digest: '0e9cc487bbf8cdeb2550aec69378e6a8e3ddcb3d3918daeb073fd5fec1b7208b', cache: /immutable/ },
  { origin: admin, path: '/_releases/2c835d08a2523a40ef53/admin/royal-mail-checks.js', release: '2c835d08a2523a40ef53', digest: '458efe5760ab5fc43ee96056bb4e5a0330ea6b512e36ddd22e84c957b2b35fd0', cache: /immutable/ },
  { origin: staff, path: '/_releases/2c835d08a2523a40ef53/claude-shim.js', release: '2c835d08a2523a40ef53', digest: '19d6ed438376bb30773a0713cd2e2b3244613494d988279fc19136419fbc6439', cache: /immutable/ },
  { origin: staff, path: '/_releases/938333294423bd68f62e/claude-shim.js', release: '2c835d08a2523a40ef53', digest: '19d6ed438376bb30773a0713cd2e2b3244613494d988279fc19136419fbc6439', cache: /immutable/ },
  { origin: trade, path: '/_releases/2c835d08a2523a40ef53/wholesale/wholesale.js', release: '2c835d08a2523a40ef53', digest: 'bcd1d9bceefeb6aa51d7795d63cde8d9a36f98aaa6e5ee7bf84a2c0d46b4870e', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/brew-photo-motion.css', release: '2c835d08a2523a40ef53', digest: '10902de233b74ccd89ac2955c13a37fec7efa77b54802d5690455149d6f35ea8', cache: /immutable/ },
  { origin: retail, path: '/_releases/2c835d08a2523a40ef53/consumer-preview/assets/brew-photo-motion.js', release: '2c835d08a2523a40ef53', digest: 'bcf73e3eb0a8ac575697a296444efd4aea10b5fe8a9eb68bba1e0be911965348', cache: /immutable/ },
  { origin: admin, path: '/_releases/2c835d08a2523a40ef53/admin/consumer.css', release: '2c835d08a2523a40ef53', digest: 'e01c6981e11ee3edaf1e1b6e0d8467ded33cbbb4beabc92c0c58b38d2bb1194c', cache: /immutable/ },
  { origin: admin, path: '/_releases/f0f470e7c5c536481960/admin/consumer.css', release: '2c835d08a2523a40ef53', digest: 'e01c6981e11ee3edaf1e1b6e0d8467ded33cbbb4beabc92c0c58b38d2bb1194c', cache: /immutable/ },
  { origin: trade, path: '/_releases/2c835d08a2523a40ef53/wholesale/wholesale.css', release: '2c835d08a2523a40ef53', digest: 'dde4ef1067be556d71c715a117ea3d6d467e3395529f19e93582eb07cae36ece', cache: /immutable/ },
  { origin: trade, path: '/_releases/03e158561666d8e9319f/wholesale/wholesale.css', release: '2c835d08a2523a40ef53', digest: 'dde4ef1067be556d71c715a117ea3d6d467e3395529f19e93582eb07cae36ece', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/account-head.js', release: '15fc3ae5c709f45bb7f2', digest: 'e396dfcd05da9ed0acc91400583db0188be681bc1485478cce79b6674158de91', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/account-page.js', release: '15fc3ae5c709f45bb7f2', digest: '4765eea6a214454e93ffd93aef5fbe699b48e3c62661129c6c8777660c8ad77a', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/account-store.js', release: '15fc3ae5c709f45bb7f2', digest: 'f832ff3747fb2ee5780e51adc6172f4ecc9cbb02c6519fb73206de3ad7b727fc', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/account.css', release: '15fc3ae5c709f45bb7f2', digest: '2cd29833b5bb44db700bdb9db8dc57acc499d91c3d155e19cb2b6713cdd41759', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/account.js', release: '15fc3ae5c709f45bb7f2', digest: '28baa47c7df0c2a0e58c6a3e7870a31f7c8691cc3d675c3791eb576fb200fa9e', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/app.js', release: '15fc3ae5c709f45bb7f2', digest: 'cf2f548a1a6e3023d83310623ff801c18616c4b6db0d91b73c04354a3f75669f', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/availability.js', release: '15fc3ae5c709f45bb7f2', digest: '0a3976935347b39cb630a23491cc63aab2cd456810fe8fc208ce89b1b60b76dc', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/beta-orders.js', release: '15fc3ae5c709f45bb7f2', digest: 'c7e1a68a5a61d6b103622a4320ede9536418b5676ccabbfc23683c0fdf31fee9', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/checkout-motion.css', release: '15fc3ae5c709f45bb7f2', digest: 'c63184dfe75c99ab65080f5b6a6c3e539ee7cd2edb848212880c22fb74ff2c3c', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/checkout-motion.js', release: '15fc3ae5c709f45bb7f2', digest: 'c809e0d66b14835785bf439bb55147f09aada235fd90101d323873faa39a3f9b', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/checkout-page.js', release: '15fc3ae5c709f45bb7f2', digest: '65b1f45208603737359a87aa58ead295d2640c669d0fb0a522a44cfb9c7b9600', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/checkout.css', release: '15fc3ae5c709f45bb7f2', digest: '9989225977e1bc89b397d64316a1a77e8acd3c46bdba63cf939bb91f6fe8fd40', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/checkout.js', release: '15fc3ae5c709f45bb7f2', digest: 'aaa7165552014edd4ee388189a9cee399609ba90b86dad71135bc75922bc908b', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/coffee-filters.js', release: '15fc3ae5c709f45bb7f2', digest: '24480c0cdf1b0b3ec7691e505e77172356fcaafb1838b188bfd7712425f59bc8', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/collection.js', release: '15fc3ae5c709f45bb7f2', digest: '79de352485026d8e161b04ed80eed7648ff13a781fc9d1e0720e5bb1fa4b959b', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/contact.js', release: '15fc3ae5c709f45bb7f2', digest: '741e6a2004cc72aa5e02e1191fb71ea33e2ade28b33dcb8efd6a942bc7c8d932', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/editor-inventory.js', release: '15fc3ae5c709f45bb7f2', digest: 'f065e8478b476acdfb8560c76407b516d829b6912d2f101e1568a2c4b17d5609', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/editor-layout.js', release: '15fc3ae5c709f45bb7f2', digest: 'b33394aff18499bb94b4a70753eb888dd25d5073b6787aadf2873b0d39c958df', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/editor-model.js', release: '15fc3ae5c709f45bb7f2', digest: 'b0c89aec3d9cc036ec2ff77cec1e75c07844a8389b71c0e713a8c8b7d80c1ce2', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/editor-photo-url.js', release: '15fc3ae5c709f45bb7f2', digest: '3e48b731edf58ca1241546462da08845cc1239d869ae113714bc07d6f721898e', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/editor-presentation.js', release: '15fc3ae5c709f45bb7f2', digest: '3e2cf9c850edc2d297ae00104e14927cc89cc4b517f23fc86db150d477b0faac', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/editor-render.css', release: '15fc3ae5c709f45bb7f2', digest: 'e6fd7dd93206bd5ab95054c808516f683a4eba1d2c2cd85a72d871fd697f42e7', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/editor-render.js', release: '15fc3ae5c709f45bb7f2', digest: '8ff7642f70f2a58a46920e9664ea70eff982ce745773e1530381a95e24d49653', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/editor-seo.js', release: '15fc3ae5c709f45bb7f2', digest: 'eff46faa0c27b2109c6be6b77040bc2915a035166d4a257764566dbb21f197d5', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/editor-shop-widgets.js', release: '15fc3ae5c709f45bb7f2', digest: 'f83c2668c8c0dda221eff6afd19ad189eb56c6e06c4a499a619edfb9d9f11136', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/editor-text.js', release: '15fc3ae5c709f45bb7f2', digest: '581b9d1fb75e5c72eb9420e433902f4511e213013e4b80619fab0c2c2992a5b0', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/editorial.css', release: '15fc3ae5c709f45bb7f2', digest: 'd94fe859f6656ce5342b35a3615d8856bf91d79f4ceff82a5df9e4b04b2ec927', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/finder.js', release: '15fc3ae5c709f45bb7f2', digest: '7e0de8876072d4344880b08affe950bb76fa8c2ad9be0717f38f04e6cabe7b2f', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/home.css', release: '15fc3ae5c709f45bb7f2', digest: '3bedaa8768ed4b7da358976814f18ba5cbe61e944f4e8988357a770e59ab347a', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/home.js', release: '15fc3ae5c709f45bb7f2', digest: 'b8f6f193a9c4a975f31c69a71593d47b20e0e76c4c0db9d794be2dcde7d4a532', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/html.js', release: '15fc3ae5c709f45bb7f2', digest: '10285239af1f117dee8edaf73cb105817282c3e297c5921fd2fd533d890b25d0', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/norwich-city.js', release: '15fc3ae5c709f45bb7f2', digest: '0784be81d28cf543d90746774773781adf88bf5b6a9870e7b2fc79f6fde4f165', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/norwich-home.css', release: '15fc3ae5c709f45bb7f2', digest: '249f7a803b58d5892f7960701b414016fea78dcad4745ae19a9fdfbfc0307475', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/norwich-home.js', release: '15fc3ae5c709f45bb7f2', digest: '9b86ca65f879ee33a7599a8586d9c752200382e27690865b1f49cebb99d02843', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/norwich-pages.css', release: '15fc3ae5c709f45bb7f2', digest: '27c251582f84d8f88e9b9191ff3576e2dc487454552d457d0ced7288ab4d1e6b', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/norwich-pages.js', release: '15fc3ae5c709f45bb7f2', digest: 'feb3ae6183df2e5c9dd4fb261aa34fa6617df3d9621db56938cfccb046f5901f', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/norwich-shop.css', release: '15fc3ae5c709f45bb7f2', digest: '8b59b34cf75267cf900e7f15825b6c1de080a5d17792f5b2852055f2198459b4', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/norwich-shop.js', release: '15fc3ae5c709f45bb7f2', digest: '8b88b222c0faaa460daa686c647fca55bd372cec0374b70a7df0e49bb9c3327e', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/norwich.css', release: '15fc3ae5c709f45bb7f2', digest: '55804cfd20b41e7b591184103282330a4632a6a58a9466204fb35efd83dbd823', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/order-confirmation.css', release: '15fc3ae5c709f45bb7f2', digest: '60a039b3423f9ccd78105615d053fe219bfea895e7540c7461e7f57344ed00db', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/order-confirmation.js', release: '15fc3ae5c709f45bb7f2', digest: '819d1e031e3d0c563cc29b82b4a96b36412fe295c1a935121d0b3e8079971967', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/pages.css', release: '15fc3ae5c709f45bb7f2', digest: 'a46745e416af7fbf9e5c20a9ea87e0457ab9aa93cd3c61fedde396e29d80c9ce', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/product-content.js', release: '15fc3ae5c709f45bb7f2', digest: '3c12c2867e067cae696842c91507758ea4eb8d44de563465d2ec1779e5405999', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/product-page.css', release: '15fc3ae5c709f45bb7f2', digest: 'eaec80c301dcbdab27cc66fbfce897f31115f2e98b2926caa799a17d765702c7', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/product-page.js', release: '15fc3ae5c709f45bb7f2', digest: '881e2353d4e8bb46ddb9a6b2fe0c147fc86e854d32bcd1508da09f0a176f6612', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/product-paths.js', release: '15fc3ae5c709f45bb7f2', digest: 'b7c5a4acbcfd36fd5ddaba6c8d6906057e4be6be7c96f4d565c1d1a7c80ee7d0', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/products-additions.js', release: '15fc3ae5c709f45bb7f2', digest: 'dcc5f1aeea54afcfc0c875d835c3c903d1ae09851903dd65960c6d591b05a4f6', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/products.js', release: '15fc3ae5c709f45bb7f2', digest: 'b081f878845b2cd6997b8de2631b6fa74b490518187204778486db8dab9fee80', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/receipt.css', release: '15fc3ae5c709f45bb7f2', digest: 'f5d19ba9dc505743e7a941d10d7f0a6feaf377f9dea40c9471d7f13319a29a91', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/receipt.js', release: '15fc3ae5c709f45bb7f2', digest: '5422bb3417ec6027f82305980899da69f845c90494c5d23f26a7aabb9786cacf', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/shop-preferences.js', release: '15fc3ae5c709f45bb7f2', digest: '8a33dc2523ecc13f0b958b941b7dc470030773b5f9ee2477b34ed42b0c7f3c74', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/shop.css', release: '15fc3ae5c709f45bb7f2', digest: '01c724b31bb8f83b33caf4bc7b0da754e0df36edd23e22a5db56d1e4d3d95669', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/store.js', release: '15fc3ae5c709f45bb7f2', digest: '1b2621067e30e06788d5b3a94e72977ffa97577a7c38f3e360791d96de09e3b9', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/storefront-head.js', release: '15fc3ae5c709f45bb7f2', digest: '5ddb62bcb52cc89ee2df7cafee84c28c1dcd11fd0306c51bd37cb6c45f26c787', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/storefront-navigation.css', release: '15fc3ae5c709f45bb7f2', digest: '80818ceb644331f8f0605d4c947d094f7a12dcc990bcc1b410a5ba53f239fbb4', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/storefront-views.js', release: '15fc3ae5c709f45bb7f2', digest: '2615bffa275c076afa6b6d8a54aa82db5440fb98456298051e9edacd86e161c0', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/style.css', release: '15fc3ae5c709f45bb7f2', digest: '61820860e01e4dd7519bd49b155edc70d4f7499d745ee4020e32dfa0ce0524af', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/support.css', release: '15fc3ae5c709f45bb7f2', digest: '126d7b74137b85f378dbc1caf69d70e24b6c1c98e2d3b8e41a331907f5f586c4', cache: /immutable/ },
  { origin: rota, path: '/_releases/15fc3ae5c709f45bb7f2/rota/move-impact.js', release: '15fc3ae5c709f45bb7f2', digest: 'a100ada619502ad3b04659b1fa4dbe95daec2a96c38ad3c16a64ac71229adf0f', cache: /immutable/ },
  { origin: rota, path: '/_releases/15fc3ae5c709f45bb7f2/rota/prepare-week.js', release: '15fc3ae5c709f45bb7f2', digest: '2a50bbb95b917e9c4cf7bacd1e8297544649d619017fc9be4b0695c6096636c8', cache: /immutable/ },
  { origin: rota, path: '/_releases/15fc3ae5c709f45bb7f2/rota/staffing.js', release: '15fc3ae5c709f45bb7f2', digest: '8d7e0f31fb766e8a8db96f8cef91a77d737a40c5e7d0a48c986d5794b099f70e', cache: /immutable/ },
  { origin: admin, path: '/_releases/15fc3ae5c709f45bb7f2/admin/admin.js', release: '15fc3ae5c709f45bb7f2', digest: '5bbe76e6f218a84dc48542206cd58192b71555054574f877938bf81ee20b3a95', cache: /immutable/ },
  { origin: admin, path: '/_releases/c3ccd63491a82fba18ef/admin/admin.js', release: '15fc3ae5c709f45bb7f2', digest: '5bbe76e6f218a84dc48542206cd58192b71555054574f877938bf81ee20b3a95', cache: /immutable/ },
  { origin: admin, path: '/_releases/15fc3ae5c709f45bb7f2/admin/wholesale.js', release: '15fc3ae5c709f45bb7f2', digest: 'df44eec49248ca13479adb522f0c0dd862446d6dbdce140f108ca55c425d2a3d', cache: /immutable/ },
  { origin: admin, path: '/_releases/15fc3ae5c709f45bb7f2/admin/wholesale-invoice-workspace.js', release: '15fc3ae5c709f45bb7f2', digest: '12d4eb16720013a9a416a5eb660659364de87d1da37646ab5e55a275bd39ea6e', cache: /immutable/ },
  { origin: admin, path: '/_releases/15fc3ae5c709f45bb7f2/admin/wholesale-invoices.js', release: '15fc3ae5c709f45bb7f2', digest: '7a4315e1268b2573384f8a4b59a38563608412bce2ad5b9f9a78986ade697e77', cache: /immutable/ },
  { origin: admin, path: '/_releases/15fc3ae5c709f45bb7f2/admin/wholesale-invoices.css', release: '15fc3ae5c709f45bb7f2', digest: '4323c5b151ab9abb4529d3d47de9c938ecc89f2770bd074ce82a20192a0e6b86', cache: /immutable/ },
  { origin: admin, path: '/_releases/15fc3ae5c709f45bb7f2/admin/payment-hub-receipts.js', release: '15fc3ae5c709f45bb7f2', digest: '94aa332900c4f06c2da1ef14fc30606895b721e3337a65a58408fb13f8bba6e2', cache: /immutable/ },
  { origin: admin, path: '/_releases/15fc3ae5c709f45bb7f2/admin/quickbooks.js', release: '15fc3ae5c709f45bb7f2', digest: 'ff3f59faf2137e6dbe55efa124b82d92e486befcf2c1907950da03d68b439aa8', cache: /immutable/ },
  { origin: admin, path: '/_releases/15fc3ae5c709f45bb7f2/admin/quickbooks-history.js', release: '15fc3ae5c709f45bb7f2', digest: '54309bba4fd4f177375780e5309280b7e6a73ab5df03ed415d0c60a1d0181fd0', cache: /immutable/ },
  { origin: admin, path: '/_releases/15fc3ae5c709f45bb7f2/admin/quickbooks-history.css', release: '15fc3ae5c709f45bb7f2', digest: 'b679356cac017d49f6c2f528dc01876a0f2f91ab1f8aada6a835e6c52c2000d7', cache: /immutable/ },
  { origin: admin, path: '/_releases/15fc3ae5c709f45bb7f2/admin/payroll-review.css', release: '15fc3ae5c709f45bb7f2', digest: '13fb2429b9bd1d6f6c7ac52d87eb748688a95df3da9cf91f3a856e0f237f5a0d', cache: /immutable/ },
  { origin: admin, path: '/_releases/15fc3ae5c709f45bb7f2/admin/wholesale-insights.css', release: '15fc3ae5c709f45bb7f2', digest: '71ae8f862c592e409dcb2c03303664f4c85a2b40153e9549e3bbeb96d61986c4', cache: /immutable/ },
  { origin: admin, path: '/_releases/15fc3ae5c709f45bb7f2/admin/wholesale-insights.js', release: '15fc3ae5c709f45bb7f2', digest: 'a7f83d9d5167f36c6147571e29f7fe7089d41a323fbc8165a23f8b2f5f4a5bff', cache: /immutable/ },
  { origin: admin, path: '/_releases/15fc3ae5c709f45bb7f2/admin/wholesale-tabs.css', release: '15fc3ae5c709f45bb7f2', digest: '1618bef7e632d21a547aecf5d7168a015d8446e7c3c55814fc16cd279d9dec73', cache: /immutable/ },
  { origin: admin, path: '/_releases/15fc3ae5c709f45bb7f2/admin/wholesale-tabs.js', release: '15fc3ae5c709f45bb7f2', digest: 'a9016857700ea5bdc8f6ddd198ac2199d25ada9bf4fc0a5d8a186c9fa32a1e25', cache: /immutable/ },
  { origin: admin, path: '/_releases/15fc3ae5c709f45bb7f2/shared/payroll-review.js', release: '15fc3ae5c709f45bb7f2', digest: 'b824dd34878be60e9df354685045fa51438496645446bed67402eaafcdcbf6fd', cache: /immutable/ },
  { origin: admin, path: '/_releases/15fc3ae5c709f45bb7f2/admin/crm-account-billing.js', release: '15fc3ae5c709f45bb7f2', digest: '6a303c62a5cc9f4fdc944e1ff9cffa1f47b7eb638922c5f6236a5959a00658b5', cache: /immutable/ },
  { origin: admin, path: '/_releases/15fc3ae5c709f45bb7f2/admin/payment-hub-allocation.js', release: '15fc3ae5c709f45bb7f2', digest: '21fc7133331e797c903f95c2d232d6049a340ff0edb41eb4cd1b73088f5016e0', cache: /immutable/ },
  { origin: admin, path: '/_releases/15fc3ae5c709f45bb7f2/admin/quickbooks-history-checks.js', release: '15fc3ae5c709f45bb7f2', digest: '9879780e2849f8525281a1654df83fcb677bcf6874fee26990c5cebcfbf46c74', cache: /immutable/ },
  { origin: admin, path: '/_releases/15fc3ae5c709f45bb7f2/admin/wholesale-invoice-workflows.js', release: '15fc3ae5c709f45bb7f2', digest: '18e05cf62c75872ca37b602f07053b2d8d2e7e3e8da04729f29d483c6fa6a8dd', cache: /immutable/ },
  { origin: admin, path: '/_releases/15fc3ae5c709f45bb7f2/admin/admin.css', release: '15fc3ae5c709f45bb7f2', digest: 'bd491f61b7d24349d159813e422bb481e49a61d322c615ae698cbc89d6bce5da', cache: /immutable/ },
  { origin: admin, path: '/_releases/15fc3ae5c709f45bb7f2/admin/consumer-collection.js', release: '15fc3ae5c709f45bb7f2', digest: 'f888ec2bf56dcbacb6a321b36861433d1fe088a5b8d9d2c61b219f430da766d0', cache: /immutable/ },
  { origin: admin, path: '/_releases/15fc3ae5c709f45bb7f2/admin/consumer.js', release: '15fc3ae5c709f45bb7f2', digest: '74a83ebd5690af2de3b6b06f57f0c460da7b4707f6b8b1b791c767b081a7c9f0', cache: /immutable/ },
  { origin: admin, path: '/_releases/15fc3ae5c709f45bb7f2/admin/sickness.js', release: '15fc3ae5c709f45bb7f2', digest: '5513bef8d79bcc0275f6f0ca266a74f1f2c01c211368ed2bb90ae21aec53de0c', cache: /immutable/ },
  { origin: admin, path: '/_releases/15fc3ae5c709f45bb7f2/admin/sickness.css', release: '15fc3ae5c709f45bb7f2', digest: 'dd5def1418c6c7ce1d2a7a72f7d17e84ac82cb737dc92f0211858570110cee9e', cache: /immutable/ },
  { origin: admin, path: '/_releases/15fc3ae5c709f45bb7f2/admin/wholesale-shipping.js', release: '15fc3ae5c709f45bb7f2', digest: 'c5f50b23d6787eff3708afc281cc1a386bb6cf1f9444d7704de18e7c91e287d0', cache: /immutable/ },
  { origin: admin, path: '/_releases/15fc3ae5c709f45bb7f2/admin/wholesale-workspace.css', release: '15fc3ae5c709f45bb7f2', digest: '29402368c8aba8ea0ff5f13154f1edb9e79d894aa5a5bd6a23c2a0ed1755dc60', cache: /immutable/ },
  { origin: admin, path: '/_releases/15fc3ae5c709f45bb7f2/admin/workspace-team.css', release: '15fc3ae5c709f45bb7f2', digest: '55a885e8c77a88133d1e985640e9c3d0f768680644ab4d5eaf9a51f026c6a4b9', cache: /immutable/ },
  { origin: admin, path: '/_releases/15fc3ae5c709f45bb7f2/shared/workspace-theme.css', release: '15fc3ae5c709f45bb7f2', digest: '0aef28aa3e819687ee8d147914b6bcf5379f10f7ffcccf84079de794ea916587', cache: /immutable/ },
  { origin: staff, path: '/_releases/15fc3ae5c709f45bb7f2/diary/core.js', release: '15fc3ae5c709f45bb7f2', digest: '7128736c3abe8546851ddf58417bb2d7125cfdc2663410f3566aacd3d86d5e31', cache: /immutable/ },
  { origin: staff, path: '/_releases/15fc3ae5c709f45bb7f2/diary/setup.js', release: '15fc3ae5c709f45bb7f2', digest: 'dd139a320146d1fb95476946051d672cf6107ad233e471a9c3e418b4215098a1', cache: /immutable/ },
  { origin: staff, path: '/_releases/15fc3ae5c709f45bb7f2/diary/start.js', release: '15fc3ae5c709f45bb7f2', digest: '52ed877415cb9aea7bcab976ef3cbbc3580c944c1966a672143266ad56861aaa', cache: /immutable/ },
  { origin: staff, path: '/_releases/15fc3ae5c709f45bb7f2/diary/today.js', release: '15fc3ae5c709f45bb7f2', digest: '05b5cc724fdae8218cbbed838544be9e9377ff710b2ef729e80bda6889999df9', cache: /immutable/ },
  { origin: staff, path: '/_releases/15fc3ae5c709f45bb7f2/diary/week.js', release: '15fc3ae5c709f45bb7f2', digest: 'dcd7565cbc0e1d0682b713445fac8aac46db69a5a3fee3b039552e4b70b3404a', cache: /immutable/ },
  { origin: staff, path: '/_releases/15fc3ae5c709f45bb7f2/diary/workspace-refinements.css', release: '15fc3ae5c709f45bb7f2', digest: '309c07e1779b7ec507606d820c212162da99a89b340e5a38fcbfe46087e20bae', cache: /immutable/ },
  { origin: staff, path: '/_releases/15fc3ae5c709f45bb7f2/orders/orders.js', release: '15fc3ae5c709f45bb7f2', digest: 'b153f8cd7dce3d04e014333dc9acc88b9b1e8612d7971f3956421b271c0f94e4', cache: /immutable/ },
  { origin: staff, path: '/_releases/15fc3ae5c709f45bb7f2/orders/orders.css', release: '15fc3ae5c709f45bb7f2', digest: '94e1460a044c2299931c9e902e14bba11d117fb500010ffdd092498bc52d5c06', cache: /immutable/ },
  { origin: staff, path: '/_releases/15fc3ae5c709f45bb7f2/shared/wholesale-preparation.css', release: '15fc3ae5c709f45bb7f2', digest: '50a4b0d7963f72230185b8a79fbe8dddba1b25bb8682275bd80f018a437dc01a', cache: /immutable/ },
  { origin: rota, path: '/_releases/15fc3ae5c709f45bb7f2/rota/rota.js', release: '15fc3ae5c709f45bb7f2', digest: '3653a6db724a07fe06e2ec55f993c0177a2ee42fa1a4ebceb51484c2e8a3a56d', cache: /immutable/ },
  { origin: rota, path: '/_releases/15fc3ae5c709f45bb7f2/rota/rota.css', release: '15fc3ae5c709f45bb7f2', digest: 'a5bc9aade67e7f5a77c4b958b910b353afe8308c7e2d04c1645ae461b492f6a8', cache: /immutable/ },
  { origin: rota, path: '/_releases/15fc3ae5c709f45bb7f2/rota/leave.css', release: '15fc3ae5c709f45bb7f2', digest: 'a484f93b23567bc82483adf43cea0805e8576445301a17137cfaee65fd16aa2f', cache: /immutable/ },
  { origin: staff, path: '/_releases/15fc3ae5c709f45bb7f2/diary/shell.js', release: '15fc3ae5c709f45bb7f2', digest: 'de6e34bb12a72f5b603f93c60947d13d38950d54114c3ae5f9ed425cf2f3260c', cache: /immutable/ },
  { origin: staff, path: '/_releases/15fc3ae5c709f45bb7f2/orders/account.css', release: '15fc3ae5c709f45bb7f2', digest: 'd72036bf3a240bb36a6bb5e569f0eed9f54c7db436762bd3082a190f4c400325', cache: /immutable/ },
  { origin: staff, path: '/_releases/15fc3ae5c709f45bb7f2/shared/staff-navigation.css', release: '15fc3ae5c709f45bb7f2', digest: '1021f425a0e801f15b78f0917e48bde52bedee311782254d3c6f1940d59c608c', cache: /immutable/ },
  { origin: staff, path: '/_releases/15fc3ae5c709f45bb7f2/shared/staff-navigation.js', release: '15fc3ae5c709f45bb7f2', digest: '77c888ec2951d0e4b22f0e4ea2e604866b456e420500b5dc94ebca57b98e492c', cache: /immutable/ },
  { origin: staff, path: '/_releases/15fc3ae5c709f45bb7f2/shared/workspace-theme.css', release: '15fc3ae5c709f45bb7f2', digest: '0aef28aa3e819687ee8d147914b6bcf5379f10f7ffcccf84079de794ea916587', cache: /immutable/ },
  { origin: rota, path: '/_releases/15fc3ae5c709f45bb7f2/rota/planner.css', release: '15fc3ae5c709f45bb7f2', digest: '8eac04f399920a764f9a57183ca4be369ab8a1b46947180cce3851d0fd928575', cache: /immutable/ },
  { origin: rota, path: '/_releases/15fc3ae5c709f45bb7f2/rota/planner.js', release: '15fc3ae5c709f45bb7f2', digest: 'fe2fcea0f3fd84953c8cc3ff7648e0ee6a7acd25fedb97ed6c7f9d765b6904e1', cache: /immutable/ },
  { origin: rota, path: '/_releases/15fc3ae5c709f45bb7f2/rota/leave.js', release: '15fc3ae5c709f45bb7f2', digest: '92d49e6d3a7a0a436dba7bd4dd0cd001995f6276555f176f3c3f34dda9a2dbfe', cache: /immutable/ },
  { origin: rota, path: '/_releases/15fc3ae5c709f45bb7f2/rota/sickness.css', release: '15fc3ae5c709f45bb7f2', digest: '8b8d6c432324551814332df3398b0ebc2d3d2dd5749d2bb11ab5582f32c54b6b', cache: /immutable/ },
  { origin: admin, path: '/_releases/15fc3ae5c709f45bb7f2/admin/overview.css', release: '15fc3ae5c709f45bb7f2', digest: '6b12f0a454f24fcc97ff9c86ca647dde264f1a63baa822266a33daa1a48d870f', cache: /immutable/ },
  { origin: admin, path: '/_releases/15fc3ae5c709f45bb7f2/admin/overview.js', release: '15fc3ae5c709f45bb7f2', digest: '3dd84de422b74eb69c862d169542a2c939eb304cd0378ef36ec97e3241386d7b', cache: /immutable/ },
  { origin: admin, path: '/_releases/15fc3ae5c709f45bb7f2/admin/settings.css', release: '15fc3ae5c709f45bb7f2', digest: '8cca7101a16722f81b4c2fd1b0330336a492a5242ce8f6dc0f6f822385bd9419', cache: /immutable/ },
  { origin: admin, path: '/_releases/15fc3ae5c709f45bb7f2/admin/settings.js', release: '15fc3ae5c709f45bb7f2', digest: 'c7b00f3cca13d95d0872bd37087f9f43a4a11a354cf5d79bfa34c73c784ce286', cache: /immutable/ },
  { origin: admin, path: '/_releases/15fc3ae5c709f45bb7f2/admin/consumer-editor.js', release: '15fc3ae5c709f45bb7f2', digest: '0e9cc487bbf8cdeb2550aec69378e6a8e3ddcb3d3918daeb073fd5fec1b7208b', cache: /immutable/ },
  { origin: admin, path: '/_releases/15fc3ae5c709f45bb7f2/admin/royal-mail-checks.js', release: '15fc3ae5c709f45bb7f2', digest: '62d77ced8f4aa24dbe43ab4fb80941e04b309131889bc1613129196317574135', cache: /immutable/ },
  { origin: staff, path: '/_releases/15fc3ae5c709f45bb7f2/claude-shim.js', release: '15fc3ae5c709f45bb7f2', digest: 'a31a7aacb8bdd9b609c2282d0e0a3f7f4b36e997ed0af461b9a788b9ac3e5715', cache: /immutable/ },
  { origin: trade, path: '/_releases/15fc3ae5c709f45bb7f2/wholesale/wholesale.js', release: '15fc3ae5c709f45bb7f2', digest: '99e3d26569884845438ecc324b55adb191dc77294ecd17c05acf8cb3bf9ecbbb', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/brew-photo-motion.css', release: '15fc3ae5c709f45bb7f2', digest: '10902de233b74ccd89ac2955c13a37fec7efa77b54802d5690455149d6f35ea8', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/brew-photo-motion.js', release: '15fc3ae5c709f45bb7f2', digest: 'bcf73e3eb0a8ac575697a296444efd4aea10b5fe8a9eb68bba1e0be911965348', cache: /immutable/ },
  { origin: admin, path: '/_releases/15fc3ae5c709f45bb7f2/admin/consumer.css', release: '15fc3ae5c709f45bb7f2', digest: '4489a5667e47235425b3169a8ab4f1656c65979777379a9ce78dab72c8b5b104', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/checkout-diagnostics.js', release: '15fc3ae5c709f45bb7f2', digest: '3dfbbc7c71963dac5bac30b0a2ba74d40635f773e128b564fdfca02ab99b8185', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/coffee-recommendations.js', release: '15fc3ae5c709f45bb7f2', digest: '8789615ffd8de4fb2d7dde62eaf3ad9af9b266efd06d6e8981051c7caea9c91d', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/coffee-restock.js', release: '15fc3ae5c709f45bb7f2', digest: '4b818ddfdf6d2898c70936d621072f6c9454012cc4a1ff0aeed5506f4342de81', cache: /immutable/ },
  { origin: retail, path: '/_releases/15fc3ae5c709f45bb7f2/consumer-preview/assets/restock-plan.js', release: '15fc3ae5c709f45bb7f2', digest: 'becbd24592786e7b59c5a3586ac864b8a2b6cf019aa652bc1a60ef25c25a5b82', cache: /immutable/ },
  { origin: rota, path: '/_releases/15fc3ae5c709f45bb7f2/rota/staffing-plan.js', release: '15fc3ae5c709f45bb7f2', digest: '33e90e506e51d7fd7a3a6fdcd3f2c54631beb835d5e98d3843c3e39a4e76356e', cache: /immutable/ },
  { origin: staff, path: '/_releases/15fc3ae5c709f45bb7f2/shared/dispatch-plan.js', release: '15fc3ae5c709f45bb7f2', digest: 'eee20f1588ee87e3bbe2b1c4952ab8051045c4be51f553bdae621f8b87a24703', cache: /immutable/ },
  { origin: staff, path: '/_releases/15fc3ae5c709f45bb7f2/shared/sales-bridge.js', release: '15fc3ae5c709f45bb7f2', digest: 'f13cf9f201ff7b8e7b702216f0b3e60e4bb58c74a7a1d2ec39a0a7a941b7b916', cache: /immutable/ },
  { origin: trade, path: '/_releases/15fc3ae5c709f45bb7f2/wholesale/wholesale.css', release: '15fc3ae5c709f45bb7f2', digest: 'df10dd155a3a2242e8f43cc12e718db95f0203c48ec18113cf86d5d92a2cd9a7', cache: /immutable/ },
  { origin: admin, path: '/_releases/15fc3ae5c709f45bb7f2/admin/crm-account-consolidation.css', release: '15fc3ae5c709f45bb7f2', digest: '2cf52f8c5f614d238d63dd24001885c14cee99aeb5e2ac1d6d8e83b6f340fca7', cache: /immutable/ },
  { origin: admin, path: '/_releases/1942d63336b26214414f/admin/crm-account-consolidation.css', release: '15fc3ae5c709f45bb7f2', digest: '2cf52f8c5f614d238d63dd24001885c14cee99aeb5e2ac1d6d8e83b6f340fca7', cache: /immutable/ },
  { origin: admin, path: '/_releases/15fc3ae5c709f45bb7f2/admin/crm-account.css', release: '15fc3ae5c709f45bb7f2', digest: '5f83b1b92d9779b4da90bb98cd4ca3b4a299c278c2d51be8a0145c6e9686cfc0', cache: /immutable/ },
  { origin: admin, path: '/_releases/77bdd52ec7ed8072b164/admin/crm-account.css', release: '15fc3ae5c709f45bb7f2', digest: '5f83b1b92d9779b4da90bb98cd4ca3b4a299c278c2d51be8a0145c6e9686cfc0', cache: /immutable/ },
  { origin: admin, path: '/_releases/15fc3ae5c709f45bb7f2/admin/crm-account.js', release: '15fc3ae5c709f45bb7f2', digest: 'd9d1e7988489e8a0bcdd22809c6ed2a100347f920507c8d5a8625c732607f10f', cache: /immutable/ },
  { origin: admin, path: '/_releases/15fc3ae5c709f45bb7f2/admin/crm.css', release: '15fc3ae5c709f45bb7f2', digest: '74f8d4ae195c1aeb5a9b2ddee1957c94d1f49ab508903083c2f3878e64746029', cache: /immutable/ },
  { origin: admin, path: '/_releases/4574b7f59964762d48dd/admin/crm.css', release: '15fc3ae5c709f45bb7f2', digest: '74f8d4ae195c1aeb5a9b2ddee1957c94d1f49ab508903083c2f3878e64746029', cache: /immutable/ },
  { origin: admin, path: '/_releases/15fc3ae5c709f45bb7f2/admin/crm.js', release: '15fc3ae5c709f45bb7f2', digest: '4409773a4a8b3c2de996fea9f5ea04551a9ae7f2db2c4d79b9ab1f3da0dbe9f5', cache: /immutable/ },
];
const olderRelease = asset => asset.release ?? asset.path.split('/')[2];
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
    manifest.retained.includes(olderRelease(asset)))];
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

const missingAsset = Symbol('asset not yet available');

function makeGet(request) {
  const pending = [];
  let active = 0;
  return async (path, origin, status, { type, cache, location = null, headers, read, allowMissing = false, timeout = 15_000 } = {}) => {
    const url = new URL(path, origin);
    if (active >= 8) await new Promise(resolve => pending.push(resolve));
    else active++;
    try {
      const response = await request(url, {
        method: 'GET', redirect: 'manual', cache: 'no-store', headers, signal: AbortSignal.timeout(timeout),
      });
      try {
        assert.equal(response.headers.get('access-control-allow-origin'), null, url.href);
        assert.equal(response.headers.get('set-cookie'), null, url.href);
        assert.equal(response.headers.get('location'), location, url.href);
        assert.match(response.headers.get('x-robots-tag') ?? '', /noindex/, url.href);
        if (allowMissing && response.status === 404) return missingAsset;
        assert.equal(response.status, status, url.href);
        if (type) assert.match(response.headers.get('content-type') ?? '', type, url.href);
        if (cache) assert.match(response.headers.get('cache-control') ?? '', cache, url.href);
        return await read?.(response, url.href);
      } finally {
        if (!response.bodyUsed) await response.body?.cancel();
      }
    } finally {
      const next = pending.shift();
      if (next) next();
      else active--;
    }
  };
}

async function verifyAsset(get, { origin, path, digest, previousDigest, propagation, cache, type }, liveRetry) {
  const rawRollout = previousDigest && !path.startsWith('/_releases/');
  const retry = (rawRollout || propagation) && liveRetry;
  const options = {
    type: type ?? (path.endsWith('.css') ? /text\/css/ : /javascript/), cache,
    allowMissing: Boolean(retry && propagation),
    async read(response) {
      return sha256(Buffer.from(await response.arrayBuffer()));
    },
  };
  const deadline = retry && retry.now() + retry.duration;
  let actual = await get(path, origin, 200, options);
  // Retry only an expected new URL's 404 or the prior release's exact unversioned bytes.
  while (retry && (actual === missingAsset || (rawRollout && actual === previousDigest && actual !== digest))) {
    if (deadline - retry.now() <= retry.interval) break;
    await retry.wait(retry.interval);
    const remaining = Math.floor(deadline - retry.now());
    if (remaining <= 0) break;
    actual = await get(path, origin, 200, { ...options, timeout: Math.min(15_000, remaining) });
  }
  assert.notEqual(actual, missingAsset, `HTTP 404 verifying expected asset ${new URL(path, origin)}`);
  assert.equal(actual, digest, `Asset digest for ${path}`);
}

export function verifyPublicAsset(request, asset, liveRetry) {
  return verifyAsset(makeGet(request), asset, liveRetry);
}

function verifyPublicAssets(revision, request, liveRetry, priorAssets = olderRetainedAssets) {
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
    ...['/api/rota/week/staffing?site=cafe', '/api/rota/week/staffing/input?site=cafe&day=2026-12-14'].flatMap(path => [
      get(path, rota, 401, requiresSignIn),
      ...[retail, trade].map(origin => get(path, origin, 404)),
    ]),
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
    ...[...assets, ...priorAssets].map(asset => verifyAsset(get, asset, liveRetry)),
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
      olderRetainedAssets.filter(asset => manifest.retained.includes(olderRelease(asset))));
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
      [staff, '/orders/', ['/orders/orders.css', '/orders/orders.js', '/orders/account.css', '/shared/wholesale-preparation.css',
        '/orders/shipping.js', '/shared/wholesale-preparation.js']],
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
        for (const path of [workspace, feature, allocationFeature, receiptsFeature, quickbooksFeature, historyFeature,
          '/admin/settings.js', '/admin/royal-mail-checks.js', '/admin/royal-mail-tracking.js', '/admin/wholesale-shipping.js',
          '/admin/wholesale.js', '/shared/wholesale-preparation.js']) {
          assert.ok(html.includes(`src="${pinnedAsset(path)}"`), 'Admin script URL for ' + path + ' on ' + url);
        }
        assert.ok(html.includes(`<link rel="stylesheet" href="${pinnedAsset(stylesheet)}">`), 'Payment Hub stylesheet URL on ' + url);
        for (const asset of [historyStylesheet, '/admin/admin.css', '/admin/settings.css', '/admin/workspace-team.css',
          '/admin/royal-mail-tracking.css', '/shared/workspace-theme.css']) {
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
