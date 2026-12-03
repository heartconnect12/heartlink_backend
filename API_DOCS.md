# HeartLink Backend — Complete API Documentation

Base URL (Local): `http://localhost:3000`  
Content-Type: `application/json`

---

## Authentication & Security

- If `INTERNAL_API_KEY` is configured in `.env`, all `/api/v1/*` endpoints require:
  ```http
  x-api-key: <INTERNAL_API_KEY>
  ```
- Missing or invalid key returns `401 Unauthorized`:
  ```json
  { "ok": false, "error": "Unauthorized" }
  ```
- Rate limit: `120` requests per minute per IP.

---

## Order Status Codes

| Code | Meaning | Terminal? |
| :--- | :--- | :--- |
| `10` | Created | No |
| `20` | Processing | No |
| `30` | Success | Yes |
| `40` | Failure | Yes |

---

## 1. Service & Health

### `GET /`
Returns service status and endpoint directory.

**Response (`200 OK`):**
```json
{
  "status": "ok",
  "service": "heartlink-backend",
  "endpoints": {
    "health": "GET /health",
    "payCreate": "POST /api/v1/pay/create",
    "payQuery": "POST /api/v1/pay/query",
    "paySupplement": "POST /api/v1/pay/supplement",
    "payoutCreate": "POST /api/v1/payout/create",
    "payoutQuery": "POST /api/v1/payout/query",
    "balance": "GET /api/v1/balance",
    "webhook": "POST /webhooks/toppay"
  }
}
```

### `GET /health`
Returns server health, uptime (seconds), and ISO timestamp.

**Response (`200 OK`):**
```json
{
  "status": "ok",
  "service": "heartlink-backend",
  "uptime": 42.185,
  "timestamp": "2026-12-03T08:13:00.000Z"
}
```

---

## 2. Pay-In (Collect / Deposit)

### `POST /api/v1/pay/create`
Creates a TopPay collect order and returns checkout & UPI app deep links.

**Request Body:**
| Field | Type | Required | Rules | Description |
| :--- | :--- | :--- | :--- | :--- |
| `orderAmount` | `integer` | **Yes** | `>= 1` (no decimals) | Amount in INR |
| `orderNum` | `string` | No | `4–64` chars | Unique merchant order ID (auto-generated if omitted) |
| `callback` | `string` | No | Valid URI | Override webhook URL (defaults to `${APP_BASE_URL}/webhooks/toppay`) |
| `redirectUrl` | `string` | No | Valid URI | URL to redirect user after payment |

**Example Request:**
```bash
curl -X POST http://localhost:3000/api/v1/pay/create \
  -H "Content-Type: application/json" \
  -d '{
    "orderAmount": 500,
    "redirectUrl": "https://yourapp.com/payment-success"
  }'
```

**Response (`200 OK`):**
```json
{
  "ok": true,
  "orderNum": "PAY_1796285450000_a1b2c3",
  "data": {
    "platOrderNum": "PAY1483771634191044608",
    "payUrl": "https://...",
    "paytm": "paytmmp://cash_wallet?pa=...",
    "upi": "upi://pay?pa=...",
    "gpay": "gpay://pay?pa=...",
    "phonepe": "phonepe://pay?pa=..."
  }
}
```

---

### `POST /api/v1/pay/query`
Queries the latest status of a pay-in order from TopPay and updates the local store.

**Request Body:**
| Field | Type | Required | Rules | Description |
| :--- | :--- | :--- | :--- | :--- |
| `orderNum` | `string` | **Yes** | `4–64` chars | Merchant order ID |

**Example Request:**
```bash
curl -X POST http://localhost:3000/api/v1/pay/query \
  -H "Content-Type: application/json" \
  -d '{ "orderNum": "PAY_1796285450000_a1b2c3" }'
```

**Response (`200 OK`):**
```json
{
  "ok": true,
  "data": {
    "platOrderNum": "PAY1483771634191044608",
    "merchantCode": "S820211021094748000001",
    "orderNum": "PAY_1796285450000_a1b2c3",
    "status": 30,
    "orderAmount": "500",
    "realAmount": "500"
  }
}
```

---

### `POST /api/v1/pay/supplement`
Submits a UTR (Unique Transaction Reference) for manual pay-in order replenishment.

**Request Body:**
| Field | Type | Required | Rules | Description |
| :--- | :--- | :--- | :--- | :--- |
| `orderNum` | `string` | **Yes** | `4–64` chars | Merchant order ID |
| `utr` | `string` | **Yes** | `6–64` chars | Bank/UPI UTR reference |

**Example Request:**
```bash
curl -X POST http://localhost:3000/api/v1/pay/supplement \
  -H "Content-Type: application/json" \
  -d '{
    "orderNum": "PAY_1796285450000_a1b2c3",
    "utr": "123456789012"
  }'
```

**Response (`200 OK`):**
```json
{
  "ok": true,
  "data": "supplement order success"
}
```

---

## 3. Payout (Withdrawal / Proxy Loan)

### `POST /api/v1/payout/create`
Creates a payout to a **Bank Account (`payType: "1"`)** or **UPI VPA (`payType: "2"`)**.

**Request Body:**
| Field | Type | Required | Rules | Description |
| :--- | :--- | :--- | :--- | :--- |
| `orderAmount` | `string` | **Yes** | `^\d+(\.\d{1,2})?$` | Amount in INR (up to 2 decimals) |
| `payType` | `string` | No | `"1"` or `"2"` (default `"1"`) | `"1"` = Bank card, `"2"` = UPI |
| `bankCode` | `string` | When `payType="1"` | `^[A-Z]{4}[A-Z0-9]{7}$` | 11-char IFSC code |
| `bankAccount` | `string` | When `payType="1"` | `4–40` chars | Beneficiary bank account number |
| `bankUsername` | `string` | **Yes** (both modes) | `1–120` chars | Beneficiary name |
| `upi` | `string` | When `payType="2"` | Valid UPI VPA (`name@bank`) | Beneficiary UPI address |
| `orderNum` | `string` | No | `4–64` chars | Unique merchant order ID (auto-generated if omitted) |
| `callback` | `string` | No | Valid URI | Override webhook URL |

**Example Request (Bank Card):**
```bash
curl -X POST http://localhost:3000/api/v1/payout/create \
  -H "Content-Type: application/json" \
  -d '{
    "payType": "1",
    "bankCode": "SBIN0001234",
    "bankAccount": "2021071209403321313122",
    "bankUsername": "Rahul Sharma",
    "orderAmount": "999.56"
  }'
```

**Example Request (UPI):**
```bash
curl -X POST http://localhost:3000/api/v1/payout/create \
  -H "Content-Type: application/json" \
  -d '{
    "payType": "2",
    "upi": "rahul@ybl",
    "bankUsername": "Rahul Sharma",
    "orderAmount": "100.00"
  }'
```

**Response (`200 OK`):**
```json
{
  "ok": true,
  "orderNum": "CASH_1796285450000_a1b2c3",
  "data": {
    "platOrderNum": "PAY1483771634191044608"
  }
}
```

---

### `POST /api/v1/payout/query`
Queries the latest status of a payout order from TopPay.

**Request Body:**
| Field | Type | Required | Rules | Description |
| :--- | :--- | :--- | :--- | :--- |
| `orderNum` | `string` | **Yes** | `4–64` chars | Merchant order ID |

**Example Request:**
```bash
curl -X POST http://localhost:3000/api/v1/payout/query \
  -H "Content-Type: application/json" \
  -d '{ "orderNum": "CASH_1796285450000_a1b2c3" }'
```

**Response (`200 OK`):**
```json
{
  "ok": true,
  "data": {
    "platOrderNum": "PAY1483771634191044608",
    "merchantCode": "S820211021094748000001",
    "orderNum": "CASH_1796285450000_a1b2c3",
    "status": 30,
    "orderAmount": "999.56",
    "realAmount": "999.56"
  }
}
```

---

## 4. Balance

### `GET /api/v1/balance`
Queries your TopPay merchant wallet balance.

**Example Request:**
```bash
curl http://localhost:3000/api/v1/balance
```

**Response (`200 OK`):**
```json
{
  "ok": true,
  "data": {
    "merchantCode": "S820211021094748000001",
    "totalAmount": "10345.78",
    "balance": "9208.66",
    "freeze": "1137.12"
  }
}
```

---

## 5. TopPay Webhook Callback

### `POST /webhooks/toppay`
Receives asynchronous order status notifications from TopPay.

**Incoming Payload from TopPay:**
| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `platOrderNum` | `string` | Yes | TopPay platform order ID |
| `merchantCode` | `string` | Yes | Your Merchant ID |
| `orderType` | `string` | Yes | `"1"` = pay-in, `"2"` = payout |
| `orderNum` | `string` | Yes | Your merchant order ID |
| `orderAmount` | `string` | Yes | Requested order amount (INR) |
| `realAmount` | `string` | No | Actual credited/paid amount (INR) |
| `status` | `string` | Yes | `"20"` processing, `"30"` success, `"40"` failure |
| `timestamp` | `string` | Yes | Unix timestamp (seconds) |
| `utr` | `string` | No | Bank/UPI UTR reference |
| `message` | `string` | No | Status/failure reason |
| `sign` | `string` | Yes | RSA signature generated by TopPay |

**Responses:**
- `200 OK` (`text/plain`): `success` — Signature valid and order processed (or already in terminal state).
- `401 Unauthorized` (`text/plain`): `fail` — Invalid RSA signature.
- `403 Forbidden` (`text/plain`): `fail` — `merchantCode` mismatch.

---

## Error Responses

**Validation Error (`400 Bad Request`):**
```json
{
  "ok": false,
  "error": "Validation failed",
  "details": [ ... ]
}
```

**TopPay Upstream Error (`400 Bad Request` / `502 Bad Gateway`):**
```json
{
  "ok": false,
  "error": "白名单不匹配",
  "toppayCode": 999
}
```
*(If you see `toppayCode: 999` / `白名单不匹配`, whitelist your server's outbound IPv4 address in the TopPay Merchant Backend.)*
