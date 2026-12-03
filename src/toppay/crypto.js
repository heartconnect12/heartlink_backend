'use strict';

const crypto = require('crypto');

const MAX_ENCRYPT_BLOCK = 245; // 2048-bit RSA PKCS#1 v1.5 max plaintext block
const MAX_DECRYPT_BLOCK = 256; // 2048-bit RSA modulus byte length

/**
 * TopPay RSA signing & verification utility.
 * Uses chunked RSA private-key encryption (RSA_PKCS1_PADDING), NOT SHA256withRSA.
 * KeyObjects are parsed once at construction time for minimal per-request CPU overhead.
 */
class TopPayCrypto {
  constructor({ privateKeyPem, platformPublicKeyPem }) {
    this.privateKey = crypto.createPrivateKey(privateKeyPem);
    this.platformPublicKey = crypto.createPublicKey(platformPublicKeyPem);
  }

  /**
   * Formats parameters according to TopPay spec:
   * - Filters out null, undefined, and empty/whitespace-only strings
   * - Sorts keys in ASCII / lexicographical ascending order
   * - Joins as key=value&key=value without URL encoding
   */
  static paramFormat(params) {
    return Object.keys(params)
      .filter((key) => {
        const val = params[key];
        return val !== null && val !== undefined && String(val).trim() !== '';
      })
      .sort()
      .map((key) => `${key}=${params[key]}`)
      .join('&');
  }

  signParams(params) {
    const source = TopPayCrypto.paramFormat(params);
    const buffer = Buffer.from(source, 'utf8');
    const chunks = [];

    for (let offset = 0; offset < buffer.length; offset += MAX_ENCRYPT_BLOCK) {
      const chunk = buffer.subarray(offset, offset + MAX_ENCRYPT_BLOCK);
      chunks.push(
        crypto.privateEncrypt(
          { key: this.privateKey, padding: crypto.constants.RSA_PKCS1_PADDING },
          chunk
        )
      );
    }

    return Buffer.concat(chunks).toString('base64');
  }

  verifyCallback(body) {
    try {
      if (!body || typeof body !== 'object') return false;
      const { sign, ...rest } = body;
      if (!sign || typeof sign !== 'string') return false;

      const expectedSource = TopPayCrypto.paramFormat(rest);
      const cipherBuffer = Buffer.from(sign, 'base64');

      if (cipherBuffer.length === 0 || cipherBuffer.length % MAX_DECRYPT_BLOCK !== 0) {
        return false;
      }

      const chunks = [];
      for (let offset = 0; offset < cipherBuffer.length; offset += MAX_DECRYPT_BLOCK) {
        const chunk = cipherBuffer.subarray(offset, offset + MAX_DECRYPT_BLOCK);
        chunks.push(
          crypto.publicDecrypt(
            { key: this.platformPublicKey, padding: crypto.constants.RSA_PKCS1_PADDING },
            chunk
          )
        );
      }

      const decrypted = Buffer.concat(chunks).toString('utf8');
      return decrypted === expectedSource;
    } catch {
      return false;
    }
  }
}

module.exports = { TopPayCrypto, MAX_ENCRYPT_BLOCK, MAX_DECRYPT_BLOCK };
