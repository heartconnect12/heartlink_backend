'use strict';

const Fastify = require('fastify');
const cors = require('@fastify/cors');
const helmet = require('@fastify/helmet');
const rateLimit = require('@fastify/rate-limit');

const { loadConfig } = require('./config/env');
const { TopPayClient, TopPayApiError } = require('./toppay/client');
const { OrderStore } = require('./store/orderStore');

const healthRoutes = require('./routes/health');
const payRoutes = require('./routes/pay');
const payoutRoutes = require('./routes/payout');
const balanceRoutes = require('./routes/balance');
const webhookRoutes = require('./routes/webhook');

function buildApp(overrides = {}) {
  const config = overrides.config || loadConfig();
  const app = Fastify({
    logger: overrides.logger ?? { level: config.logLevel },
    trustProxy: true,
    bodyLimit: 1048576, // 1 MB
  });

  if (config.toppay.usingEphemeralKeys) {
    app.log.warn(
      'TOPPAY_PRIVATE_KEY / TOPPAY_PLAT_PUBLIC_KEY not set. Using ephemeral RSA keys for local development.'
    );
  }

  const toppay =
    overrides.toppay ||
    new TopPayClient({
      baseUrl: config.toppay.baseUrl,
      merchantCode: config.toppay.merchantCode,
      privateKeyPem: config.toppay.privateKeyPem,
      platformPublicKeyPem: config.toppay.platformPublicKeyPem,
      timeoutMs: config.toppay.timeoutMs,
    });

  const orderStore = overrides.orderStore || new OrderStore();

  app.register(helmet);
  app.register(cors, { origin: true });
  app.register(rateLimit, {
    max: 120,
    timeWindow: '1 minute',
  });

  // Optional internal API key protection for /api/v1/*
  app.addHook('onRequest', async (request, reply) => {
    if (!config.internalApiKey) return;
    if (!request.url.startsWith('/api/v1/')) return;

    const provided = request.headers['x-api-key'];
    if (provided !== config.internalApiKey) {
      return reply.code(401).send({ ok: false, error: 'Unauthorized' });
    }
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof TopPayApiError) {
      request.log.warn({ code: error.code, msg: error.message }, 'TopPay API error');
      return reply.code(error.statusCode).send({
        ok: false,
        error: error.message,
        toppayCode: error.code,
      });
    }

    if (error.validation) {
      return reply.code(400).send({
        ok: false,
        error: 'Validation failed',
        details: error.validation,
      });
    }

    request.log.error(error);
    return reply.code(error.statusCode || 500).send({
      ok: false,
      error: config.isProd ? 'Internal Server Error' : error.message,
    });
  });

  app.register(healthRoutes);
  app.register(payRoutes, { prefix: '/api/v1/pay', toppay, orderStore, config });
  app.register(payoutRoutes, { prefix: '/api/v1/payout', toppay, orderStore, config });
  app.register(balanceRoutes, { prefix: '/api/v1/balance', toppay });
  app.register(webhookRoutes, { prefix: '/webhooks', toppay, orderStore, config });

  app.addHook('onClose', async () => {
    await toppay.close();
  });

  return { app, config, toppay, orderStore };
}

module.exports = { buildApp };
