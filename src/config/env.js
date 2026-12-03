'use strict';

const crypto = require('crypto');
require('dotenv').config();

function normalizePem(value, type) {
  if (!value || !value.trim()) return '';
  const trimmed = value.trim().replace(/\\n/g, '\n');
  if (trimmed.includes('-----BEGIN')) return trimmed;

  const header = type === 'private' ? 'PRIVATE KEY' : 'PUBLIC KEY';
  const lines = trimmed.replace(/\s+/g, '').match(/.{1,64}/g) || [];
  return `-----BEGIN ${header}-----\n${lines.join('\n')}\n-----END ${header}-----`;
}

function loadConfig() {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const isProd = nodeEnv === 'production';

  let privateKeyPem = normalizePem(process.env.TOPPAY_PRIVATE_KEY, 'private');
  let platformPublicKeyPem = normalizePem(process.env.TOPPAY_PLAT_PUBLIC_KEY, 'public');
  let usingEphemeralKeys = false;

  if (!privateKeyPem && isProd) {
    throw new Error('TOPPAY_PRIVATE_KEY must be configured in production.');
  }

  if (!privateKeyPem || !platformPublicKeyPem) {
    // Generate ephemeral keys for missing key(s) so the server boots cleanly
    // (if TOPPAY_PLAT_PUBLIC_KEY is missing, signature verification fails closed until configured)
    const pair = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    if (!privateKeyPem) privateKeyPem = pair.privateKey;
    if (!platformPublicKeyPem) platformPublicKeyPem = pair.publicKey;
    usingEphemeralKeys = true;
  }

  return {
    nodeEnv,
    isProd,
    port: Number(process.env.PORT || 3000),
    host: process.env.HOST || '0.0.0.0',
    logLevel: process.env.LOG_LEVEL || 'info',
    appBaseUrl: (process.env.APP_BASE_URL || 'http://localhost:3000').replace(/\/+$/, ''),
    internalApiKey: process.env.INTERNAL_API_KEY || '',
    toppay: {
      baseUrl: (process.env.TOPPAY_BASE_URL || 'https://india-openapi.toppay.asia').replace(/\/+$/, ''),
      merchantCode: process.env.TOPPAY_MCH_ID || 'S820211021094748000001',
      timeoutMs: Number(process.env.TOPPAY_TIMEOUT_MS || 8000),
      privateKeyPem,
      platformPublicKeyPem,
      usingEphemeralKeys,
    },
  };
}

module.exports = { loadConfig, normalizePem };
