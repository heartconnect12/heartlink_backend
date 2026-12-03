'use strict';

async function webhookRoutes(fastify, { toppay, orderStore, config }) {
  fastify.post('/toppay', async (request, reply) => {
    const payload = request.body;

    if (!payload || typeof payload !== 'object') {
      return reply.code(400).type('text/plain').send('fail');
    }

    if (payload.merchantCode !== config.toppay.merchantCode) {
      request.log.warn(
        { receivedMerchantCode: payload.merchantCode },
        'Rejected TopPay callback: merchantCode mismatch'
      );
      return reply.code(403).type('text/plain').send('fail');
    }

    if (!toppay.verifyCallback(payload)) {
      request.log.warn({ orderNum: payload.orderNum }, 'Rejected TopPay callback: invalid RSA signature');
      return reply.code(401).type('text/plain').send('fail');
    }

    const { applied, wasTerminal } = orderStore.applyStatusUpdate(payload.orderNum, {
      platOrderNum: payload.platOrderNum,
      orderType: Number(payload.orderType),
      orderAmount: payload.orderAmount,
      realAmount: payload.realAmount,
      status: Number(payload.status),
      utr: payload.utr || null,
      message: payload.message || null,
    });

    request.log.info(
      { orderNum: payload.orderNum, status: payload.status, applied, wasTerminal },
      'Processed TopPay callback'
    );

    // TopPay requires the exact plain-text string "success"
    return reply.code(200).type('text/plain').send('success');
  });
}

module.exports = webhookRoutes;
