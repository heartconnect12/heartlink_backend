# HeartLink Backend (TopPay India Integration)

Optimized Node.js + Fastify backend for TopPay India OpenAPI.

## Quick Start

```bash
cd heartlink_backend
npm install
cp .env.example .env
npm run keys:generate   # Optional: generate 2048-bit RSA keys for TopPay Dashboard
npm test                # Run unit & integration tests
npm start               # Start server on http://localhost:3000
```

## Endpoints

- `GET /health` — Health check
- `POST /api/v1/pay/create` — Create collect (pay-in) order
- `POST /api/v1/pay/query` — Query collect order status
- `POST /api/v1/pay/supplement` — Submit UTR replenishment
- `POST /api/v1/payout/create` — Create payout (bank card `payType=1` or UPI `payType=2`)
- `POST /api/v1/payout/query` — Query payout order status
- `GET /api/v1/balance` — Query TopPay merchant balance
- `POST /webhooks/toppay` — TopPay order status callback (verifies RSA signature, returns `"success"`)
