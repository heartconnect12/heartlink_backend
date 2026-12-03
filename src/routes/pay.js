'use strict';

const crypto = require('crypto');

const createPaySchema = {
  body: {
    type: 'object',
    required: ['orderAmount'],
    additionalProperties: false,
    properties: {
      orderNum: { type: 'string', minLength: 4, maxLength: 64 },
      orderAmount: { type: 'integer', minimum: 1 }, // TopPay collect-order does not support decimals
      redirectUrl: { type: 'string', format: 'uri' },
      callback: { type: 'string', format: 'uri' },
    },
  },
};

const queryPaySchema = {
  body: {
    type: 'object',
    required: ['orderNum'],
    additionalProperties: false,
    properties: {
      orderNum: { type: 'string', minLength: 4, maxLength: 64 },
    },
  },
};

const supplementPaySchema = {
  body: {
    type: 'object',
    required: ['orderNum', 'utr'],
    additionalProperties: false,
    properties: {
      orderNum: { type: 'string', minLength: 4, maxLength: 64 },
      utr: { type: 'string', minLength: 6, maxLength: 64 },
    },
  },
};

async function payRoutes(fastify, { toppay, orderStore, config }) {
  fastify.post('/create', { schema: createPaySchema }, async (request, reply) => {
    const orderNum = request.body.orderNum || `PAY_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const callback = request.body.callback || `${config.appBaseUrl}/webhooks/toppay`;

    const data = await toppay.createPayOrder({
      orderNum,
      orderAmount: request.body.orderAmount,
      callback,
      redirectUrl: request.body.redirectUrl,
    });

    orderStore.create({
      orderNum,
      orderType: 1,
      orderAmount: String(request.body.orderAmount),
      platOrderNum: data.platOrderNum,
    });

    return reply.code(200).send({
      ok: true,
      orderNum,
      data,
    });
  });

  fastify.post('/query', { schema: queryPaySchema }, async (request) => {
    const data = await toppay.queryPayOrder(request.body.orderNum);
    if (data && data.status !== undefined) {
      orderStore.applyStatusUpdate(request.body.orderNum, {
        status: Number(data.status),
        realAmount: data.realAmount,
        platOrderNum: data.platOrderNum,
      });
    }
    return { ok: true, data };
  });

  fastify.post('/supplement', { schema: supplementPaySchema }, async (request) => {
    const data = await toppay.supplementPayOrder({
      orderNum: request.body.orderNum,
      utr: request.body.utr,
    });
    return { ok: true, data };
  });
}

module.exports = payRoutes;
