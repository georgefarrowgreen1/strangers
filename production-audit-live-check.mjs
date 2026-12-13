import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const current = '1d2525c7fc162050fb79';
const retained = '95cce6d9389e98024f56';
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
  { origin: retail, path: '/consumer-preview/assets/account-head.js',
    currentDigest: 'e396dfcd05da9ed0acc91400583db0188be681bc1485478cce79b6674158de91',
    retainedDigest: 'e396dfcd05da9ed0acc91400583db0188be681bc1485478cce79b6674158de91',
  },
  { origin: retail, path: '/consumer-preview/assets/account.css',
    currentDigest: '7d8ee2c8c2786cbfffe2c9c4a6fb8788ce21db213a11a5647dd9f437333dda51',
    retainedDigest: '837c46b49ed12c327c8070e1bbd95915734cda9621f73ef05fc5dffa134747fb',
  },
  { origin: retail, path: '/consumer-preview/assets/checkout-motion.css',
    currentDigest: 'c63184dfe75c99ab65080f5b6a6c3e539ee7cd2edb848212880c22fb74ff2c3c',
    retainedDigest: 'c63184dfe75c99ab65080f5b6a6c3e539ee7cd2edb848212880c22fb74ff2c3c',
  },
  { origin: retail, path: '/consumer-preview/assets/checkout-page.js',
    currentDigest: '5d27406a6459ed98028f7ed2119f7ebdeba7ca60398e431dadb63b3ad6af5e65',
    retainedDigest: 'c4735ea2009f3e839208586374b165f06c8b123e483909f3fbd63a8d4310c8b0',
  },
  { origin: retail, path: '/consumer-preview/assets/checkout.css',
    currentDigest: 'f9a27ac2bbb45d8c7a955593a477b7fe18fa663146790cc5bdfb0288717fd9ad',
    retainedDigest: '1eade89b1a9fc6698d795a0637f49feff889eaa6e299bd4d7436546b80f7be56',
  },
  { origin: retail, path: '/consumer-preview/assets/checkout.js',
    currentDigest: 'e14b283d2f4705ebb12212f08a2425d4f913d69b09ae393f49491aa88ceed038',
    retainedDigest: 'e70e6291b4dfcdfea3b96fce8d9e142dbd022959671aedab48c01ea65cf288e0',
  },
  { origin: retail, path: '/consumer-preview/assets/coffee-filters.js',
    currentDigest: '24480c0cdf1b0b3ec7691e505e77172356fcaafb1838b188bfd7712425f59bc8',
    retainedDigest: '45b07110393f472bd29fecc5af66a1f0ba735d66d34bfaf6ce66de4071e977d8',
  },
  { origin: retail, path: '/consumer-preview/assets/contact.js',
    currentDigest: '741e6a2004cc72aa5e02e1191fb71ea33e2ade28b33dcb8efd6a942bc7c8d932',
    retainedDigest: '1cf53a0e38d88d580e77c099a7d313c2bb16b17da1bb261ad19122bb30d77a7b',
  },
  { origin: retail, path: '/consumer-preview/assets/editor-model.js',
    currentDigest: '27bddd61c426bf1483ec7ebbab656a8959c4d1f88149945b726adb1af34f53e5',
    retainedDigest: '882778e3ed3cf846a979e3dfbaa02a5b3924c1ffc4a0fd73ae1226fa6badcab1',
  },
  { origin: retail, path: '/consumer-preview/assets/editorial.css',
    currentDigest: '08fe8ba32ea321419886959dc58ed690172cab1672458619fa31a35cfe2e7bdd',
    retainedDigest: '534877859bc9b6370e25d320b550df50b1dd15c878adab8587726867404e05c2',
  },
  { origin: retail, path: '/consumer-preview/assets/finder.js',
    currentDigest: 'fb923db039a84a3df59e1ada01ba08f28780cc70adf14809234f94a49aceb219',
    retainedDigest: 'b22e2dbf60f19775d3848437849d9ec21172a3685df455a97ab4f71d2729d4d7',
  },
  { origin: retail, path: '/consumer-preview/assets/home.css',
    currentDigest: '3bedaa8768ed4b7da358976814f18ba5cbe61e944f4e8988357a770e59ab347a',
    retainedDigest: '3bedaa8768ed4b7da358976814f18ba5cbe61e944f4e8988357a770e59ab347a',
  },
  { origin: retail, path: '/consumer-preview/assets/norwich-city.js',
    currentDigest: 'ca5f706261980610352a84244e58d9f1bd4f5737bb9af97a65e41faaa9877972',
    retainedDigest: '07bf3fd4112de9e4eab92f6643ce5099d91caeec3d6c3fa266a6f56b37101aa8',
  },
  { origin: retail, path: '/consumer-preview/assets/norwich-home.js',
    currentDigest: 'da3ce9e2f66062e136b3efd975dfaa8bc47067ff064472933fa9eb3a3c83e0f2',
    retainedDigest: '0acedf9a7b32d3ad62b917f2429615c32d07c255cba6eed7dfef19588690a54e',
  },
  { origin: retail, path: '/consumer-preview/assets/norwich-pages.js',
    currentDigest: '8f1bcdbbcd8c03d801895860147843b7c8cdb61b3ee5ce74f60f8c2410caca61',
    retainedDigest: '1b9853a83b5bc149c18a75fe8fb714e7c1500b668170ac0800cda41e1c284141',
  },
  { origin: retail, path: '/consumer-preview/assets/norwich.css',
    currentDigest: '8d832438fea62eeaf63428ad81b19a4b4f184ab7fd856b375c5da26a11000ce8',
    retainedDigest: 'a257b20e1ab4eb2d98787039590d22fa279e0c4b32f211a332f144ca7fb32634',
  },
  { origin: retail, path: '/consumer-preview/assets/order-confirmation.css',
    currentDigest: '60a039b3423f9ccd78105615d053fe219bfea895e7540c7461e7f57344ed00db',
    retainedDigest: '7fd7568a9c5cf7f66a216557f90685f2b26825fbce36ab87a7a8378a956f0d8d',
  },
  { origin: retail, path: '/consumer-preview/assets/pages.css',
    currentDigest: 'a46745e416af7fbf9e5c20a9ea87e0457ab9aa93cd3c61fedde396e29d80c9ce',
    retainedDigest: 'a46745e416af7fbf9e5c20a9ea87e0457ab9aa93cd3c61fedde396e29d80c9ce',
  },
  { origin: retail, path: '/consumer-preview/assets/product-page.css',
    currentDigest: 'e8cf7845a9f56e5555afd48c56afed2c25ebbcc9b0e0e70dcdcece9b4e42e8ca',
    retainedDigest: '54532818d875cc906f020479915a80ce255d6bb8aa3a2a5b592198c5131d0ed4',
  },
  { origin: retail, path: '/consumer-preview/assets/receipt.css',
    currentDigest: 'f5d19ba9dc505743e7a941d10d7f0a6feaf377f9dea40c9471d7f13319a29a91',
    retainedDigest: 'b0bdba60316ab357a8b6132a316a394be20c21c3a3f40fa1be54056936f83ae8',
  },
  { origin: retail, path: '/consumer-preview/assets/receipt.js',
    currentDigest: '5422bb3417ec6027f82305980899da69f845c90494c5d23f26a7aabb9786cacf',
    retainedDigest: '97aa06ef7b3a6fcd5bd9574129cb24f4989bf83020cffa9804be96bf217d1bf2',
  },
  { origin: retail, path: '/consumer-preview/assets/shop.css',
    currentDigest: 'e2cb72ffe854abac610f93902ddc6eb87c9d56998692989f5a6ab0a0aa5c4dad',
    retainedDigest: '2ce3ae12fcd4b6bf1e7cd532370f5c5fb40500fb2ece6a3925b58005dad03706',
  },
  { origin: retail, path: '/consumer-preview/assets/storefront-views.js',
    currentDigest: '5f9cd76a76d2a87bb5dd1e8591471c30d042d5a506ff47487d263cb629095822',
    retainedDigest: 'ffcd84854cb618291da5b8ca95224f04f3088b410026b87e56dae9c5983bee94',
  },
  { origin: retail, path: '/consumer-preview/assets/support.css',
    currentDigest: '126d7b74137b85f378dbc1caf69d70e24b6c1c98e2d3b8e41a331907f5f586c4',
    retainedDigest: 'a2b10fd64ba5778e34b27d6238ccb90a6474a0ccd12397ec8eaadcdadb1cefd3',
  },
  { origin: retail, path: '/consumer-preview/assets/account-page.js',
    currentDigest: '4765eea6a214454e93ffd93aef5fbe699b48e3c62661129c6c8777660c8ad77a',
    retainedDigest: '4765eea6a214454e93ffd93aef5fbe699b48e3c62661129c6c8777660c8ad77a',
  },
  { origin: retail, path: '/consumer-preview/assets/editor-inventory.js',
    currentDigest: '5af8f6dbc6d66c6cef73eafba78d0236f23053cb0d7c2f20caf03a23fee30a6a',
    retainedDigest: 'd2642bbae4bb90a052892710659ce0a6ec9a1d4547a4185d80b41fa2efa55919',
  },
  { origin: retail, path: '/consumer-preview/assets/norwich-home.css',
    currentDigest: '32d70abe7bdd8d35d709cfa63d78a944611e5bfd8c589f9cc7b9bcee5fcc1f72',
    retainedDigest: '9a2641b3d7e3e9b3282b8bedc41744bef306fed9f00793decc0db67a0724702d',
  },
  { origin: retail, path: '/consumer-preview/assets/norwich-pages.css',
    currentDigest: 'd0e36ab284cb7cb7b5854f55e4d594e301a6969db12a7efad580004029617be4',
    retainedDigest: '260c46d82b6ab1df09b21f27ca3947fb181c1e36ecadc88321b5c9b9500922db',
  },
  { origin: retail, path: '/consumer-preview/assets/norwich.js',
    currentDigest: '2195fbee772b94d4074f938248891bd160ce8200f3404efb45af822577c4a921',
    retainedDigest: '2195fbee772b94d4074f938248891bd160ce8200f3404efb45af822577c4a921',
  },
  { origin: retail, path: '/consumer-preview/assets/storefront-head.js',
    currentDigest: 'c1712f1a5325dda9fe6e31b8bea7e6a30b94747f3dc61c059ccf96c83b372d51',
    retainedDigest: '5b3162d96982a619544c574c1dde248cd66cf0168b083a4aeec5280a8071309f',
  },
  { origin: retail, path: '/consumer-preview/assets/storefront-navigation.css',
    currentDigest: '27fd17c550b125d79d4a059c194cc7bf00bb1a5f59114ddcd1c4b78a229ab759',
    retainedDigest: '27fd17c550b125d79d4a059c194cc7bf00bb1a5f59114ddcd1c4b78a229ab759',
  },
  { origin: retail, path: '/consumer-preview/assets/norwich-shop.css',
    currentDigest: '8d42e98047e99ba0a64d3f76d4deed5a0dd6e3332f04487cb37312215660af21',
    retainedDigest: 'e3d4f07dc81827267608e9f7e06d358a5baca11940489b8bc956a6b368ef6143',
  },
  { origin: retail, path: '/consumer-preview/assets/norwich-shop.js',
    currentDigest: 'a04b07c4e216675e02fa410c5708605e6a11de907b85ea3ec6e60fb6d500d275',
    retainedDigest: '4f1c168f03428829d5bb3992661b48f77e309b3b281efb298c77660675f69e19',
  },
  { origin: retail, path: '/consumer-preview/assets/product-page.js',
    currentDigest: '7c04397717f3d096971f3be880d4da7c6cb38e1a8fb1e86d373c5f78d693b8e7',
    retainedDigest: '832f3cd44b6158cb272b4fa6230ca696552f5893e2d9aaeae8734ff0c8de9d00',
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
  { origin: retail, path: '/consumer-preview/assets/app.js',
    currentDigest: '6f89e382853b98283711cc3c7409c2e121a13987ec9cde909687f89c2f4a8488',
    retainedDigest: 'd1d62c447bb748b67c53b14c5ced5e97a7f45cd0dd7bfd51137b57a43b859890',
  },
  { origin: retail, path: '/consumer-preview/assets/style.css',
    currentDigest: '3f376209a9920defe77819137dec203ca2db17b92d7bb751f744ccc10b6ef213',
    retainedDigest: 'd858a28fa8cbd546a49b5a4f4b558f40bdd9c3e4fc7f65c2530037e561f1a0d2',
  },
  { origin: admin, path: '/admin/admin.js',
    currentLink: '5b64ee861ea6655d64cc', currentDigest: '7d6af507be4890e9d20fc01f442eed2a15d2f377c830d8477e05a4db5827421e',
    retainedLink: '5b64ee861ea6655d64cc', retainedDigest: '7d6af507be4890e9d20fc01f442eed2a15d2f377c830d8477e05a4db5827421e',
  },
  { origin: admin, path: '/admin/wholesale.js',
    currentDigest: '60d97ef514c6f0a628f4f9e3fe043c681a9fd0e003da0393c080fb7d80f9d7ba',
    retainedDigest: '60d97ef514c6f0a628f4f9e3fe043c681a9fd0e003da0393c080fb7d80f9d7ba',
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
    currentLink: 'a7dc723585c34f5139fc', currentDigest: '8c37a18a35a871de7d0b9e993524f7219de5345f544f9835e2fa861bbb3825ad',
    retainedLink: 'a7dc723585c34f5139fc', retainedDigest: '8c37a18a35a871de7d0b9e993524f7219de5345f544f9835e2fa861bbb3825ad',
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
    currentLink: '911dd16a904f5b215e2e', currentDigest: 'b679356cac017d49f6c2f528dc01876a0f2f91ab1f8aada6a835e6c52c2000d7',
    retainedLink: '911dd16a904f5b215e2e', retainedDigest: 'b679356cac017d49f6c2f528dc01876a0f2f91ab1f8aada6a835e6c52c2000d7',
  },
  { origin: admin, path: '/admin/payroll-review.css',
    currentLink: 'f88231087642b37fd7cf', currentDigest: '13fb2429b9bd1d6f6c7ac52d87eb748688a95df3da9cf91f3a856e0f237f5a0d',
    retainedLink: 'f88231087642b37fd7cf', retainedDigest: '13fb2429b9bd1d6f6c7ac52d87eb748688a95df3da9cf91f3a856e0f237f5a0d',
  },
  { origin: admin, path: '/admin/wholesale-insights.css',
    currentLink: '6346b5b02a5341bd4395', currentDigest: 'd9b0beda6a90d5380c1d50c291f38a5459e3b73c03e1778c316d55c2288c56c9',
    retainedLink: '6346b5b02a5341bd4395', retainedDigest: 'd9b0beda6a90d5380c1d50c291f38a5459e3b73c03e1778c316d55c2288c56c9',
  },
  { origin: admin, path: '/admin/wholesale-insights.js',
    currentDigest: '3a5c6138f59dad25fc44509cef3ff83e89cc569f949039eabca5408e1c60c9ce',
    currentRawDigest: '0471168d492c9b6dc789f66f34d109f9fef86840e9856df2da467b13e15c0a2e',
    retainedDigest: 'ee920de655798c987879ec3a4fc0e70a81fa040ea831306d2a2d2e98b63ea174',
    retainedRawDigest: '0471168d492c9b6dc789f66f34d109f9fef86840e9856df2da467b13e15c0a2e',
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
    currentLink: '99e202eefb037754f52d', currentDigest: '154a755c8534ae50d55a6e0a65f565f177249ff958c84bc3b24da692878bfe99',
    retainedLink: '99e202eefb037754f52d', retainedDigest: '154a755c8534ae50d55a6e0a65f565f177249ff958c84bc3b24da692878bfe99',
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
    currentLink: '04a59162127e53cb83d4', currentDigest: 'dd5def1418c6c7ce1d2a7a72f7d17e84ac82cb737dc92f0211858570110cee9e',
    retainedLink: '04a59162127e53cb83d4', retainedDigest: 'dd5def1418c6c7ce1d2a7a72f7d17e84ac82cb737dc92f0211858570110cee9e',
  },
  { origin: admin, path: '/admin/wholesale-shipping.js',
    currentDigest: 'c5f50b23d6787eff3708afc281cc1a386bb6cf1f9444d7704de18e7c91e287d0',
    retainedDigest: 'c5f50b23d6787eff3708afc281cc1a386bb6cf1f9444d7704de18e7c91e287d0',
  },
  { origin: admin, path: '/admin/wholesale-workspace.css',
    currentLink: '5324b9fac25ef2dd0249', currentDigest: '29402368c8aba8ea0ff5f13154f1edb9e79d894aa5a5bd6a23c2a0ed1755dc60',
    retainedLink: '5324b9fac25ef2dd0249', retainedDigest: '29402368c8aba8ea0ff5f13154f1edb9e79d894aa5a5bd6a23c2a0ed1755dc60',
  },
  { origin: admin, path: '/admin/workspace-team.css',
    currentLink: '4dae52c09bd547af5b57', currentDigest: '55a885e8c77a88133d1e985640e9c3d0f768680644ab4d5eaf9a51f026c6a4b9',
    retainedLink: '4dae52c09bd547af5b57', retainedDigest: '55a885e8c77a88133d1e985640e9c3d0f768680644ab4d5eaf9a51f026c6a4b9',
  },
  { origin: admin, path: '/shared/workspace-theme.css',
    currentLink: '20d63cf32f78a19ac25e', currentDigest: '0aef28aa3e819687ee8d147914b6bcf5379f10f7ffcccf84079de794ea916587',
    retainedLink: '20d63cf32f78a19ac25e', retainedDigest: '0aef28aa3e819687ee8d147914b6bcf5379f10f7ffcccf84079de794ea916587',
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
    currentLink: '48df6ece0a155456960e', currentDigest: '309c07e1779b7ec507606d820c212162da99a89b340e5a38fcbfe46087e20bae',
    retainedLink: '48df6ece0a155456960e', retainedDigest: '309c07e1779b7ec507606d820c212162da99a89b340e5a38fcbfe46087e20bae',
  },
  { origin: staff, path: '/orders/orders.js',
    currentLink: 'e06bacd05c9d07796a3f', currentDigest: 'b153f8cd7dce3d04e014333dc9acc88b9b1e8612d7971f3956421b271c0f94e4',
    retainedLink: 'e06bacd05c9d07796a3f', retainedDigest: 'b153f8cd7dce3d04e014333dc9acc88b9b1e8612d7971f3956421b271c0f94e4',
  },
  { origin: staff, path: '/orders/orders.css',
    currentLink: 'd6f83cbe79e94763d98c', currentDigest: '94e1460a044c2299931c9e902e14bba11d117fb500010ffdd092498bc52d5c06',
    retainedLink: 'd6f83cbe79e94763d98c', retainedDigest: '94e1460a044c2299931c9e902e14bba11d117fb500010ffdd092498bc52d5c06',
  },
  { origin: staff, path: '/shared/wholesale-preparation.css',
    currentLink: '540df0991947ee6d4030', currentDigest: '50a4b0d7963f72230185b8a79fbe8dddba1b25bb8682275bd80f018a437dc01a',
    retainedLink: '540df0991947ee6d4030', retainedDigest: '50a4b0d7963f72230185b8a79fbe8dddba1b25bb8682275bd80f018a437dc01a',
  },
  { origin: rota, path: '/rota/rota.js',
    currentDigest: '3653a6db724a07fe06e2ec55f993c0177a2ee42fa1a4ebceb51484c2e8a3a56d',
    retainedDigest: '3653a6db724a07fe06e2ec55f993c0177a2ee42fa1a4ebceb51484c2e8a3a56d',
  },
  { origin: rota, path: '/rota/rota.css',
    currentLink: '582b613d415f872bfdf2', currentDigest: 'a5bc9aade67e7f5a77c4b958b910b353afe8308c7e2d04c1645ae461b492f6a8',
    retainedLink: '582b613d415f872bfdf2', retainedDigest: 'a5bc9aade67e7f5a77c4b958b910b353afe8308c7e2d04c1645ae461b492f6a8',
  },
  { origin: rota, path: '/rota/leave.css',
    currentLink: 'de6bfb96075df32a701d', currentDigest: 'a484f93b23567bc82483adf43cea0805e8576445301a17137cfaee65fd16aa2f',
    retainedLink: 'de6bfb96075df32a701d', retainedDigest: 'a484f93b23567bc82483adf43cea0805e8576445301a17137cfaee65fd16aa2f',
  },
  { origin: staff, path: '/diary/shell.js',
    currentLink: '96ed76348efe632c562f', currentDigest: 'de6e34bb12a72f5b603f93c60947d13d38950d54114c3ae5f9ed425cf2f3260c',
    retainedLink: '96ed76348efe632c562f', retainedDigest: 'de6e34bb12a72f5b603f93c60947d13d38950d54114c3ae5f9ed425cf2f3260c',
  },
  { origin: staff, path: '/orders/account.css',
    currentLink: '4f96f4e464d7d5c58010', currentDigest: 'd72036bf3a240bb36a6bb5e569f0eed9f54c7db436762bd3082a190f4c400325',
    retainedLink: '4f96f4e464d7d5c58010', retainedDigest: 'd72036bf3a240bb36a6bb5e569f0eed9f54c7db436762bd3082a190f4c400325',
  },
  { origin: staff, path: '/shared/staff-navigation.css',
    currentLink: '872774bb4fff6f9e3313', currentDigest: '1021f425a0e801f15b78f0917e48bde52bedee311782254d3c6f1940d59c608c',
    retainedLink: '872774bb4fff6f9e3313', retainedDigest: '1021f425a0e801f15b78f0917e48bde52bedee311782254d3c6f1940d59c608c',
  },
  { origin: staff, path: '/shared/staff-navigation.js',
    currentLink: 'c0bd646084ec587155b2', currentDigest: '77c888ec2951d0e4b22f0e4ea2e604866b456e420500b5dc94ebca57b98e492c',
    retainedLink: 'c0bd646084ec587155b2', retainedDigest: '77c888ec2951d0e4b22f0e4ea2e604866b456e420500b5dc94ebca57b98e492c',
  },
  { origin: staff, path: '/shared/workspace-theme.css',
    currentLink: '20d63cf32f78a19ac25e', currentDigest: '0aef28aa3e819687ee8d147914b6bcf5379f10f7ffcccf84079de794ea916587',
    retainedLink: '20d63cf32f78a19ac25e', retainedDigest: '0aef28aa3e819687ee8d147914b6bcf5379f10f7ffcccf84079de794ea916587',
  },
  { origin: rota, path: '/rota/planner.css',
    currentLink: '08881cf7d62961b591c0', currentDigest: 'dde042f4ea2acfee65b996e742526f8975a555abe852cd0350ada4f29ee9e2ed',
    retainedLink: '08881cf7d62961b591c0', retainedDigest: 'dde042f4ea2acfee65b996e742526f8975a555abe852cd0350ada4f29ee9e2ed',
  },
  { origin: rota, path: '/rota/planner.js',
    currentDigest: 'fe2fcea0f3fd84953c8cc3ff7648e0ee6a7acd25fedb97ed6c7f9d765b6904e1',
    retainedDigest: 'fe2fcea0f3fd84953c8cc3ff7648e0ee6a7acd25fedb97ed6c7f9d765b6904e1',
  },
  { origin: rota, path: '/rota/leave.js',
    currentDigest: 'cfe9ff08e08a1bab2ac0e5731504f65100a39546ad1c39678a4fd421bc9a95a9',
    retainedDigest: 'cfe9ff08e08a1bab2ac0e5731504f65100a39546ad1c39678a4fd421bc9a95a9',
  },
  { origin: rota, path: '/rota/sickness.css',
    currentLink: '1b8c93ff89ec7db5561e', currentDigest: '8b8d6c432324551814332df3398b0ebc2d3d2dd5749d2bb11ab5582f32c54b6b',
    retainedLink: '1b8c93ff89ec7db5561e', retainedDigest: '8b8d6c432324551814332df3398b0ebc2d3d2dd5749d2bb11ab5582f32c54b6b',
  },
  { origin: admin, path: '/admin/overview.css',
    currentLink: '7419a199bc3d3bc06bff', currentDigest: 'd162d0606363b5cc2ed517e536b47cf2104dd5b58604a3938bd7f13d8db6e5f8',
    retainedLink: '7419a199bc3d3bc06bff', retainedDigest: 'd162d0606363b5cc2ed517e536b47cf2104dd5b58604a3938bd7f13d8db6e5f8',
  },
  { origin: admin, path: '/admin/overview.js',
    currentDigest: '01f1e27c8a1705af35b66eb0a243beae36b2b5d36c36121ef810cc784f0f2cfb',
    retainedDigest: '01f1e27c8a1705af35b66eb0a243beae36b2b5d36c36121ef810cc784f0f2cfb',
  },
  { origin: admin, path: '/admin/settings.css',
    currentLink: '895b32fc43031e4739ea', currentDigest: '8cca7101a16722f81b4c2fd1b0330336a492a5242ce8f6dc0f6f822385bd9419',
    retainedLink: '895b32fc43031e4739ea', retainedDigest: '8cca7101a16722f81b4c2fd1b0330336a492a5242ce8f6dc0f6f822385bd9419',
  },
  { origin: admin, path: '/admin/settings.js',
    currentDigest: 'c7b00f3cca13d95d0872bd37087f9f43a4a11a354cf5d79bfa34c73c784ce286',
    retainedDigest: 'c7b00f3cca13d95d0872bd37087f9f43a4a11a354cf5d79bfa34c73c784ce286',
  },
];
const assets = reviewed.flatMap(({ origin, path, currentLink = current, retainedLink = retained, currentDigest, retainedDigest, retainedOnly,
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
  await Promise.all(assets.map(async ({ path, digest }) => {
    assert.equal(sha256(await readFile(join(assetRoot, path.slice(1)))), digest, `Asset digest for ${path}`);
  }));
  console.log('Verified the exact package and current and retained browser assets.');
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
  const retailSharedAssets = ['storefront-head.js', 'style.css', 'storefront-navigation.css', 'pages.css', 'checkout.css', 'checkout-motion.css'];
  const retailRoutes = [
    ['/', ['app.js', 'home.css']],
    ['/coffee/', ['app.js', 'shop.css']],
    ['/coffee/p/in-store-gift-card/', ['app.js', 'product-page.css']],
    ['/checkout/', ['app.js', 'order-confirmation.css']],
    ['/about/', ['app.js', 'editorial.css']],
    ['/location/', ['app.js', 'editorial.css']],
    ['/brewguides/', ['app.js', 'editorial.css']],
    ['/contact/', ['app.js', 'support.css', 'contact.js']],
    ['/shipping/', ['app.js', 'support.css']],
    ['/privacy-policy/', ['app.js', 'support.css']],
    ['/terms-conditions/', ['app.js', 'support.css']],
    ['/account/', ['account-head.js', 'account-page.js', 'account.css']],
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
        for (const file of [...retailSharedAssets, ...pageAssets]) {
          const attribute = file.endsWith('.css') ? 'href' : 'src';
          const expected = pinnedAsset('/consumer-preview/assets/' + file);
          assert.ok(html.includes(`${attribute}="${expected}"`), 'Storefront asset ' + file + ' on ' + url);
        }
      },
    })),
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
    await verifyPublicAssets(revision, request);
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
        for (const path of [workspace, feature, allocationFeature, receiptsFeature, quickbooksFeature, historyFeature, '/admin/settings.js']) {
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
