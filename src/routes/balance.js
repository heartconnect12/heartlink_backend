'use strict';

async function balanceRoutes(fastify, { toppay }) {
  fastify.get('/', async () => {
    const data = await toppay.queryBalance();
    return { ok: true, data };
  });
}

module.exports = balanceRoutes;
