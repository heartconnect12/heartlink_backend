'use strict';

const { Pool } = require('undici');
const { TopPayCrypto } = require('./crypto');

class TopPayApiError extends Error {
  constructor(message, { code, statusCode = 502, response = null } = {}) {
    super(message);
    this.name = 'TopPayApiError';
    this.code = code;
    this.statusCode = statusCode;
    this.response = response;
  }
}

/**
 * High-performance TopPay India OpenAPI client backed by an undici connection pool.
 */
class TopPayClient {
  constructor({ baseUrl, merchantCode, privateKeyPem, platformPublicKeyPem, timeoutMs = 8000 }) {
    this.baseUrl = baseUrl;
    this.merchantCode = merchantCode;
    this.timeoutMs = timeoutMs;
    this.crypto = new TopPayCrypto({ privateKeyPem, platformPublicKeyPem });

    this.pool = new Pool(baseUrl, {
      connections: 50,
      pipelining: 1,
      keepAliveTimeout: 30_000,
      keepAliveMaxTimeout: 60_000,
    });
  }

  async post(path, payload) {
    const params = {
      ...payload,
      merchantCode: this.merchantCode,
      timestamp: Math.floor(Date.now() / 1000).toString(),
    };
    params.sign = this.crypto.signParams(params);

    const { statusCode, body } = await this.pool.request({
      path,
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify(params),
      bodyTimeout: this.timeoutMs,
      headersTimeout: this.timeoutMs,
    });

    const rawText = await body.text();
    if (statusCode !== 200) {
      throw new TopPayApiError(`TopPay HTTP ${statusCode}`, {
        code: statusCode,
        statusCode: 502,
        response: rawText,
      });
    }

    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw new TopPayApiError('Invalid JSON response from TopPay', {
        statusCode: 502,
        response: rawText,
      });
    }

    if (parsed.code !== 0) {
      throw new TopPayApiError(parsed.message || 'TopPay returned an error', {
        code: parsed.code,
        statusCode: 400,
        response: parsed,
      });
    }

    return parsed.data;
  }

  createPayOrder({ orderNum, orderAmount, callback, redirectUrl }) {
    return this.post('/pay/newOrder', {
      orderNum,
      orderAmount: String(orderAmount),
      callback,
      redirectUrl,
    });
  }

  queryPayOrder(orderNum) {
    return this.post('/pay/get', { orderNum });
  }

  supplementPayOrder({ orderNum, utr }) {
    return this.post('/pay/supplementOrder', { orderNum, utr });
  }

  createPayoutOrder({
    orderNum,
    payType = '1',
    bankCode,
    bankAccount,
    bankUsername,
    upi,
    orderAmount,
    callback,
  }) {
    return this.post('/cash/newOrder', {
      orderNum,
      payType: String(payType),
      bankCode,
      bankAccount,
      bankUsername,
      upi,
      orderAmount: String(orderAmount),
      callback,
    });
  }

  queryPayoutOrder(orderNum) {
    return this.post('/cash/get', { orderNum });
  }

  queryBalance() {
    return this.post('/balance/query', {});
  }

  verifyCallback(body) {
    return this.crypto.verifyCallback(body);
  }

  async close() {
    await this.pool.close();
  }
}

module.exports = { TopPayClient, TopPayApiError };
