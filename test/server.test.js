'use strict';

const { describe, it, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { buildApp } = require('../src/app');
const { TopPayCrypto } = require('../src/toppay/crypto');

describe('HeartLink Backend Server', () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });

  const mockConfig = {
    nodeEnv: 'test',
    isProd: false,
    port: 0,
    host: '127.0.0.1',
    logLevel: 'silent',
    appBaseUrl: 'http://localhost:3000',
    internalApiKey: '',
    toppay: {
      baseUrl: 'https://india-openapi.toppay.asia',
      merchantCode: 'S820211021094748000001',
      timeoutMs: 5000,
      privateKeyPem: privateKey,
      platformPublicKeyPem: publicKey,
      usingEphemeralKeys: false,
    },
  };

  const { app, orderStore } = buildApp({ config: mockConfig, logger: false });
  const platformSigner = new TopPayCrypto({
    privateKeyPem: privateKey,
    platformPublicKeyPem: publicKey,
  });

  after(async () => {
    await app.close();
  });

  it('GET /health returns 200 ok', async () => {
    const res = await app.inject({ method: 'GET', url: '/health' });
    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.equal(body.status, 'ok');
    assert.equal(body.service, 'heartlink-backend');
  });

  it('POST /api/v1/pay/create rejects decimal orderAmount', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/pay/create',
      payload: { orderAmount: 99.5 },
    });
    assert.equal(res.statusCode, 400);
    assert.equal(res.json().ok, false);
  });

  it('POST /api/v1/payout/create validates payType=1 bank fields', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/payout/create',
      payload: { payType: '1', orderAmount: '100.00' },
    });
    assert.equal(res.statusCode, 400);
    assert.equal(res.json().ok, false);
  });

  it('POST /webhooks/toppay verifies signature, updates order idempotently, and returns "success"', async () => {
    orderStore.create({
      orderNum: 'ORD_TEST_001',
      orderType: 1,
      orderAmount: '888',
      platOrderNum: 'PAY_999',
    });

    const callbackPayload = {
      platOrderNum: 'PAY_999',
      merchantCode: 'S820211021094748000001',
      orderType: '1',
      orderNum: 'ORD_TEST_001',
      orderAmount: '888',
      realAmount: '888',
      status: '30',
      timestamp: '1745377181',
      utr: 'HDFC1234567890',
    };
    callbackPayload.sign = platformSigner.signParams(callbackPayload);

    const res1 = await app.inject({
      method: 'POST',
      url: '/webhooks/toppay',
      payload: callbackPayload,
    });
    assert.equal(res1.statusCode, 200);
    assert.equal(res1.body, 'success');
    assert.equal(orderStore.get('ORD_TEST_001').status, 30);

    // Duplicate callback with status 40 should NOT overwrite terminal status 30
    const dupPayload = { ...callbackPayload, status: '40' };
    delete dupPayload.sign;
    dupPayload.sign = platformSigner.signParams(dupPayload);

    const res2 = await app.inject({
      method: 'POST',
      url: '/webhooks/toppay',
      payload: dupPayload,
    });
    assert.equal(res2.statusCode, 200);
    assert.equal(res2.body, 'success');
    assert.equal(orderStore.get('ORD_TEST_001').status, 30);
  });

  it('POST /webhooks/toppay rejects invalid signature with 401 fail', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/webhooks/toppay',
      payload: {
        merchantCode: 'S820211021094748000001',
        orderNum: 'ORD_TEST_002',
        status: '30',
        sign: 'invalid_signature',
      },
    });
    assert.equal(res.statusCode, 401);
    assert.equal(res.body, 'fail');
  });
});
