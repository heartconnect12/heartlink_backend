'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { TopPayCrypto } = require('../src/toppay/crypto');

function generatePair() {
  return crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
}

describe('TopPayCrypto', () => {
  it('formats parameters in ASCII order and filters null/empty values', () => {
    const formatted = TopPayCrypto.paramFormat({
      timestamp: '1745377181',
      merchantCode: 'S820190712000002',
      orderAmount: '999.56',
      empty: '',
      spaces: '   ',
      nil: null,
      undef: undefined,
      callback: 'https://xxx/yyy',
      orderNum: 'T1231511321515',
    });

    assert.equal(
      formatted,
      'callback=https://xxx/yyy&merchantCode=S820190712000002&orderAmount=999.56&orderNum=T1231511321515&timestamp=1745377181'
    );
  });

  it('signs and verifies payloads exceeding 245 bytes (multi-block chunking)', () => {
    const { publicKey, privateKey } = generatePair();
    const signer = new TopPayCrypto({
      privateKeyPem: privateKey,
      platformPublicKeyPem: publicKey,
    });

    const payload = {
      merchantCode: 'S820211021094748000001',
      orderNum: 'T1642593166888',
      orderAmount: '1000.00',
      realAmount: '1000.00',
      status: '30',
      orderType: '1',
      platOrderNum: 'PAY1483771634191044608',
      utr: 'HDFC12345678901234567890',
      message: 'A'.repeat(180), // Forces total formatted string > 245 bytes
      timestamp: '1745377181',
    };

    const sign = signer.signParams(payload);
    assert.equal(signer.verifyCallback({ ...payload, sign }), true);
    assert.equal(signer.verifyCallback({ ...payload, orderAmount: '999.00', sign }), false);
  });

  it('rejects malformed or tampered signatures safely', () => {
    const { publicKey, privateKey } = generatePair();
    const signer = new TopPayCrypto({
      privateKeyPem: privateKey,
      platformPublicKeyPem: publicKey,
    });

    assert.equal(signer.verifyCallback({ orderNum: '123', sign: 'not-valid-base64' }), false);
    assert.equal(signer.verifyCallback({ orderNum: '123' }), false);
    assert.equal(signer.verifyCallback(null), false);
  });
});
