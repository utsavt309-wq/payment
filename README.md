# Payment Provider Backend

A production-grade payment processing backend built with NestJS, TypeScript, and PostgreSQL.

## Table of Contents

- [Architecture](#architecture)
- [Setup & Running](#setup--running)
- [API Reference](#api-reference)
- [Database Design](#database-design)
- [Design Decisions & Trade-offs](#design-decisions--trade-offs)
- [Testing](#testing)

---

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    NestJS Application                     │
│                                                          │
│  ┌──────────┐  ┌──────────┐  ┌───────────┐             │
│  │   Auth   │  │  Cards   │  │ Payments  │             │
│  │  Module  │  │  Module  │  │  Module   │             │
│  └────┬─────┘  └────┬─────┘  └─────┬─────┘             │
│       │              │              │                    │
│       │              │      ┌───────┼──────────┐        │
│       │              │      │       │          │        │
│       │              │  ┌───▼──┐ ┌──▼───┐ ┌───▼────┐   │
│       │              │  │State │ │Retry │ │Circuit │   │
│       │              │  │Mach. │ │Svc   │ │Breaker │   │
│       │              │  └──────┘ └──┬───┘ └───┬────┘   │
│       │              │              │         │        │
│       │              │          ┌───▼─────────▼──┐     │
│       │              │          │  Mock Bank API  │     │
│       │              │          └─────────────────┘     │
│       │              │                                  │
│  ┌────▼──────────────▼──────────────────────────────┐   │
│  │              PostgreSQL (TypeORM)                  │   │
│  └───────────────────────────────────────────────────┘   │
│                                                          │
│  Cross-cutting: Correlation ID │ Idempotency │ Rate     │
│                 Limiting │ Structured Logging │ Webhooks │
└─────────────────────────────────────────────────────────┘
```

The system is organized into NestJS modules with clear boundaries:

- **Auth Module** – JWT-based registration and login
- **Cards Module** – Luhn validation, AES-256-GCM encryption, tokenization
- **Payments Module** – Payment orchestration, state machine, DB-level locking
- **Bank Module** – Mock bank API, circuit breaker, retry with exponential backoff
- **Webhooks Module** – HMAC-SHA256 signed webhook events
- **Metrics Module** – Exposes transaction stats and circuit breaker state

## Setup & Running

### Prerequisites

- Node.js 18+
- PostgreSQL 14+
- npm

### Installation

```bash
cd payment-provider
npm install
```

### Database Setup

```bash
# Create the database
createdb payment_provider

# Or via psql
psql -U postgres -c "CREATE DATABASE payment_provider;"
```

### Environment Variables

Copy the example env file and adjust as needed:

```bash
cp .env.example .env
```

Key variables:

| Variable | Description | Default |
|---|---|---|
| `DB_HOST` | PostgreSQL host | `localhost` |
| `DB_PORT` | PostgreSQL port | `5432` |
| `DB_USERNAME` | PostgreSQL user | `postgres` |
| `DB_PASSWORD` | PostgreSQL password | `postgres` |
| `DB_NAME` | Database name | `payment_provider` |
| `JWT_SECRET` | Secret for signing JWTs | - |
| `ENCRYPTION_KEY` | 64 hex char key for AES-256-GCM (32 bytes) | - |
| `WEBHOOK_SECRET` | HMAC secret for webhook signatures | - |

### Running

```bash
# Development
npm run start:dev

# Production build
npm run build
npm run start:prod
```

The server starts on port 3000 by default.

---

## API Reference

### Authentication

#### POST /auth/register
```json
{
  "email": "user@example.com",
  "password": "securepassword"
}
```
Returns: `{ "accessToken": "...", "userId": "..." }`

#### POST /auth/login
```json
{
  "email": "user@example.com",
  "password": "securepassword"
}
```
Returns: `{ "accessToken": "...", "userId": "..." }`

### Cards (requires Bearer token)

#### POST /cards
```json
{
  "cardNumber": "4532015112830366",
  "cardHolderName": "John Doe",
  "expiryMonth": 12,
  "expiryYear": 2027
}
```
Returns: `{ "token": "...", "lastFour": "0366", "cardBrand": "visa", ... }`

#### GET /cards
Lists all cards for the authenticated user (returns tokens and masked data only).

#### DELETE /cards/:token
Removes a card.

### Payments (requires Bearer token + Idempotency-Key header)

#### POST /payments
```
Headers:
  Authorization: Bearer <token>
  Idempotency-Key: <unique-key>
```
```json
{
  "cardToken": "abc123...",
  "amount": 99.99,
  "currency": "USD"
}
```
Returns transaction object with status, authorization code, etc.

#### GET /payments
Lists all transactions for the authenticated user.

#### GET /payments/:id
Get a specific transaction.

#### GET /payments/:id/history
Get transaction state history (audit trail).

### Webhooks

#### POST /webhooks/incoming
```
Headers:
  x-webhook-signature: <hmac-sha256-hex>
```
Incoming webhook endpoint. The `x-webhook-signature` header is verified against the payload using HMAC-SHA256 before processing.

### Metrics

#### GET /metrics
Returns system metrics (no auth required):
```json
{
  "transactions": {
    "totalTransactions": 150,
    "successfulTransactions": 128,
    "failedTransactions": 22,
    "successRate": "85.33%",
    "averageResponseTimeMs": 1250
  },
  "circuitBreaker": {
    "state": "CLOSED",
    "failureCount": 0,
    "lastFailureTime": null
  },
  "uptime": 3600,
  "timestamp": "2024-01-15T10:30:00.000Z"
}
```

---

## Database Design

### Tables

**users** – Account records with bcrypt-hashed passwords.

**cards** – Tokenized card storage. The full card number is encrypted with AES-256-GCM and never stored in plaintext. A SHA-256 hash of the card number enables duplicate detection without exposing the data.

**transactions** – Payment records with a strict status enum (`INITIATED`, `PROCESSING`, `AUTHORIZED`, `CAPTURED`, `FAILED`, `RETRYING`).

**transaction_history** – Audit log of every state transition. Each row records `fromState`, `toState`, `reason`, and a timestamp. This makes the entire payment lifecycle traceable.

**idempotency_keys** – Stores idempotency keys with cached responses. Keys expire after 24 hours. This is backed by PostgreSQL (not in-memory) so it works across multiple instances.

**webhook_events** – Records of webhook events with HMAC-SHA256 signatures.

### Key Indexes

- `cards.token` (unique) – Fast lookup for payment processing
- `cards.cardNumberHash` – Duplicate card detection
- `transactions.idempotencyKey` (unique) – Idempotency enforcement
- `webhook_events.transactionId` – Event lookup by transaction

---

## Design Decisions & Trade-offs

### Why PostgreSQL Advisory Locks Instead of In-Memory Locks

In-memory locks (e.g., a `Map<string, Mutex>`) only work on a single process. If you deploy two instances behind a load balancer, they don't share memory and you get race conditions. PostgreSQL advisory locks (`pg_advisory_xact_lock`) are distributed by nature — any instance connecting to the same database shares the same lock space. The lock is automatically released when the transaction commits or rolls back, so there's no risk of orphaned locks.

**Trade-off**: Advisory locks add a DB round-trip. For our use case (preventing duplicate charges), this latency is negligible compared to the bank API call (100ms-3000ms).

### Why a Dedicated Idempotency Keys Table

Storing idempotency state in the transaction table would couple payment logic with idempotency logic. A separate table lets us:
- Set independent TTLs (24h expiry)
- Handle the "request in-flight" case (status = 'processing') cleanly
- Cache the full HTTP response so we return the exact same response on replay

### Why the Bank Call Happens Outside the DB Transaction

The DB transaction acquires the advisory lock and creates the transaction record with status `INITIATED → PROCESSING`. We then commit and release the lock *before* calling the bank API. This is intentional:

1. The bank API takes 100ms-3000ms. Holding a DB transaction open that long would block other requests for the same card and waste connection pool slots.
2. If the bank call fails, we update the transaction to `FAILED` in a separate query. The state machine ensures we can only go `PROCESSING → FAILED` or `PROCESSING → AUTHORIZED`.
3. If the process crashes mid-bank-call, the transaction stays in `PROCESSING`. A background cleanup job (not implemented here, but flagged as a production concern) would catch stuck transactions.

### Circuit Breaker Configuration

The circuit breaker uses a 3-state model:
- **CLOSED** (normal): After 5 consecutive failures, trips to OPEN
- **OPEN** (rejecting): All requests fail immediately for 30 seconds
- **HALF_OPEN** (probing): Allows 2 test requests. If both succeed, closes. If any fails, reopens.

These thresholds are conservative. In production, I'd tune them based on observed error rates and bank API SLAs.

### Retry Strategy

Only transient/infrastructure errors trigger retries:
- Network timeout, rate limit, 5xx, connection errors → **retry** (up to 3 times)
- Insufficient funds, invalid card, expired card, issuer decline → **fail immediately**

This distinction matters. Retrying a "declined by issuer" response would just annoy the card network and could get our merchant account flagged.

Backoff formula: `min(500ms * 2^attempt + random(0-1000ms), 10000ms)`

The jitter prevents thundering herd when multiple retries align.

### Card Data Handling (PCI-DSS Considerations)

- Card numbers are encrypted at rest using AES-256-GCM with a per-environment key
- Only the last 4 digits and a SHA-256 hash are stored alongside the encrypted value
- The token is a random 256-bit value — not derived from the card number
- Full card numbers never appear in logs (the global exception filter strips sensitive fields)
- In a real PCI environment, the encryption key would live in a HSM or KMS, not an env var

### What I'd Add for a Real Production Deployment

1. **Stuck transaction reaper** – A cron job that finds transactions in `PROCESSING` for more than 5 minutes and marks them `FAILED`
2. **Webhook delivery** – Right now we create webhook event records but don't deliver them to an endpoint. A real system would have an async worker with its own retry logic
3. **Redis for rate limiting** – `@nestjs/throttler` uses in-memory storage by default. For multi-instance deployments, you'd swap in a Redis adapter
4. **Distributed tracing** – OpenTelemetry integration for cross-service tracing
5. **Database migrations** – TypeORM `synchronize: true` is fine for dev but production needs versioned migrations

---

## Testing

```bash
# Unit tests
npm test

# Watch mode
npm run test:watch

# Coverage
npm run test:cov
```

### Test Coverage

- **Luhn algorithm** – Valid/invalid card numbers, edge cases, formatting
- **Encryption** – Encrypt/decrypt round-trip, random IV verification, tamper detection
- **State machine** – All valid transitions, all invalid transitions, terminal state detection
- **Circuit breaker** – State transitions (CLOSED→OPEN→HALF_OPEN→CLOSED), failure threshold, reset timeout
- **Bank service** – Response structure, approximate success rate distribution
- **Webhook signatures** – HMAC generation, verification, tamper detection, constant-time comparison
