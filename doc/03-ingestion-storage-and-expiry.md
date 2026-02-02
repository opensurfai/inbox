# Inbox 03 — Ingestion, Storage, and Expiry

## Ingestion

Inbound email is handled by the worker `email()` entrypoint.

Steps:

1. Verify inbox key from the recipient address
2. Parse the raw email
3. Extract text/plain body (or fallback to raw body)
4. Extract OTP by regex
5. Store OTP in the Durable Object

---

## OTP extraction

The extractor looks for the first match of:

`/\b(\d{4,8}|\d{3}\s\d{3})\b/`

Notes:

- Only numeric codes are supported
- `123 456` is normalized to `123456`
- HTML-only emails may fail to extract

---

## Storage model

Durable Object storage key:

- `codes`: array of `{ code, expiresAt, receivedAt, sender }`

Behavior:

- On ingest, expired entries are removed
- Entries are sorted by `receivedAt` descending
- The most recent entry is returned first

---

## Expiry and consumption

- Default TTL is 60 seconds from receipt
- `readMostRecent()` consumes the returned code
- Expired codes are removed on read and via alarms

Alarms are scheduled at the earliest expiry timestamp to clean up storage.
