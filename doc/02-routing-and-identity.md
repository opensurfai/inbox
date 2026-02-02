# Inbox 02 — Routing and Identity

## Inbox key format

An inbox is addressed by an **inbox key**:

- `inboxId` length: 12 chars
- `sig` length: 6 chars
- `inboxKey = inboxId + sig`
- Alphabet: lowercase base32 (`a-z` + `2-7`)

`sig` is the first 6 chars of `HMAC-SHA256(secret, inboxId)` encoded as base32.

---

## Email routing

Inbound email is routed to:

`<inboxKey>@${EMAIL_INBOX_DOMAIN}` (defaults to `opensurf.io`)

The worker extracts the key from the recipient address and verifies it against
the shared secret.

Invalid keys are rejected and not stored.

---

## API key derivation

The read API uses a Bearer token derived from the inbox id:

`apiKey = base64url(HMAC-SHA256(secret, "api:<inboxId>"))`

This keeps inbox identity (routing) separate from API authorization (fetch).

---

## Sender filtering

Clients may pass `?sender=` to restrict matches.

Filtering is a **suffix match** on the parsed sender email, lowercased.

Example inputs:

- `sender=gmail.com` matches `user@gmail.com`
- `sender=alerts@example.com` matches that exact address
