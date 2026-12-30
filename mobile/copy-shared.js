// The phone app uses the same price, wallet and password rules as the website and server.
// This copies them in before each start or build, so the two can never drift apart.
const fs = require('node:fs');
const path = require('node:path');

const from = path.join(__dirname, '..', 'shared');
if (fs.existsSync(from)) for (const name of ['pricing.js', 'wallet.js', 'validation.js', 'menu-search.js', 'receipt.js', 'payment.js']) fs.copyFileSync(path.join(from, name), path.join(__dirname, 'shared', name));
