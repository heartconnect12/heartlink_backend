'use strict';

const crypto = require('crypto');

const createPayoutSchema = {
  body: {
    type: 'object',
    required: ['orderAmount'],
    additionalProperties: false,
    properties: {
      orderNum: { type: 'string', minLength: 4, maxLength: 64 },
      payType: { type: 'string', enum: ['1', '2'], default: '1' },
      bankCode: { type: 'string', pattern: '^[A-Z]{4}[A-Z0-9]{7}$' },
      bankAccount: { type: 'string', minLength: 4, maxLength: 40 },
      bankUsername: { type: 'string', minLength: 1, maxLength: 120 },
      upi: { type: 'string', pattern: '^[a-zA-Z0-9.\\-_]{2,256}@[a-zA-Z]{2,64}$' },
      orderAmount: { type: 'string', pattern: '^\\d+(\\.\\d{1,2})?$' },
      callback: { type: 'string', format: 'uri' },
    },
  },
};

const queryPayoutSchema = {
  body: {
    type: 'object',
    required: ['orderNum'],
    additionalProperties: false,
    properties: {
      orderNum: { type: 'string', minLength: 4, maxLength: 64 },
    },
  },
};

async function payoutRoutes(fastify, { toppay, orderStore, config }) {
  fastify.post('/create', { schema: createPayoutSchema }, async (request, reply) => {
    const { payType = '1', bankCode, bankAccount, bankUsername, upi, orderAmount } = request.body;

    if (payType === '1' && (!bankCode || !bankAccount || !bankUsername)) {
      return reply.code(400).send({
        ok: false,
        error: 'bankCode, bankAccount, and bankUsername are required when payType is "1".',
      });
    }

    if (payType === '2' && (!upi || !bankUsername)) {
      return reply.code(400).send({
        ok: false,
        error: 'upi and bankUsername are required when payType is "2".',
      });
    }

    const orderNum = request.body.orderNum || `CASH_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const callback = request.body.callback || `${config.appBaseUrl}/webhooks/toppay`;

    const data = await toppay.createPayoutOrder({
      orderNum,
      payType,
      bankCode,
      bankAccount,
      bankUsername,
      upi,
      orderAmount,
      callback,
    });

    orderStore.create({
      orderNum,
      orderType: 2,
      orderAmount: String(orderAmount),
      platOrderNum: data.platOrderNum,
    });

    return reply.code(200).send({
      ok: true,
      orderNum,
      data,
    });
  });

  fastify.post('/query', { schema: queryPayoutSchema }, async (request) => {
    const data = await toppay.queryPayoutOrder(request.body.orderNum);
    if (data && data.status !== undefined) {
      orderStore.applyStatusUpdate(request.body.orderNum, {
        status: Number(data.status),
        realAmount: data.realAmount,
        platOrderNum: data.platOrderNum,
      });
    }
    return { ok: true, data };
  });
}

module.exports = payoutRoutes;
