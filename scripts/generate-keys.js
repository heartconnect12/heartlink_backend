'use strict';

const crypto = require('crypto');

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

const publicBase64 = publicKey
  .replace(/-----BEGIN PUBLIC KEY-----/g, '')
  .replace(/-----END PUBLIC KEY-----/g, '')
  .replace(/\s+/g, '');

const privateEscaped = privateKey.trim().replace(/\n/g, '\\n');

console.log('=== 1. Paste this Base64 Public Key into TopPay Merchant Backend ===\n');
console.log(publicBase64);
console.log('\n=== 2. Add this Private Key to your .env as TOPPAY_PRIVATE_KEY ===\n');
console.log(`TOPPAY_PRIVATE_KEY="${privateEscaped}"`);
console.log('\n=== 3. Full PEM Public Key (for reference) ===\n');
console.log(publicKey);
