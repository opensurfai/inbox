# Inbox 04 — API, Security, and Operations

## HTTP API

### Create inbox

`GET /inbox/create`

- Rate-limited by IP
- Returns usage snippet with inbox key + API key

### Fetch OTP

`GET /inbox/:inboxKey/otp?sender=...`

Headers:

- `Authorization: Bearer <apiKey>`

Response:

- `200` with JSON string or `null`
- `401` on missing/invalid auth
- `400` on invalid inbox key

---

## Security model

- Single shared secret (`EMAIL_INBOX_SECRET`)
- HMAC-derived inbox keys and API keys
- Strict base32 key validation
- Timing-safe comparison for signatures

Limits:

- No per-inbox rate limiting on reads
- No replay prevention beyond read-once consumption
- Logs may include inbox id and sender address

---

## Operations

Provisioning uses `alchemy` with Cloudflare resources:

- Worker + Durable Object namespace
- Email routing and catch-all for `${EMAIL_INBOX_DOMAIN}` (defaults to `opensurf.io`)
- `EMAIL_INBOX_SECRET` bound as a secret
- `CREATE_RATE_LIMIT` for `/inbox/create`

Observability is enabled with worker logs.
