'use strict';

async function healthRoutes(fastify) {
  fastify.get('/', async () => ({
    status: 'ok',
    service: 'heartlink-backend',
    endpoints: {
      health: 'GET /health',
      payCreate: 'POST /api/v1/pay/create',
      payQuery: 'POST /api/v1/pay/query',
      paySupplement: 'POST /api/v1/pay/supplement',
      payoutCreate: 'POST /api/v1/payout/create',
      payoutQuery: 'POST /api/v1/payout/query',
      balance: 'GET /api/v1/balance',
      webhook: 'POST /webhooks/toppay',
    },
  }));

  fastify.get('/health', async () => ({
    status: 'ok',
    service: 'heartlink-backend',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  }));
}

module.exports = healthRoutes;
