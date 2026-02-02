# Inbox 01 — Principles and Non-Goals

## Principles

### 1) Minimal scope

- Extract and return OTPs only.
- Avoid anything that looks like email storage or stateful account logic.

### 2) Short-lived data

- OTPs are stored only for a fixed TTL.
- Reads purge expired entries and consume returned codes.

### 3) Deterministic behavior

- The same input email produces the same extraction result.
- Storage order and cleanup are explicit and stable.

### 4) Explicit boundaries

- All routing, identity, and auth are derived from a single secret.
- No hidden state outside Durable Object storage.

---

## Non-goals

The inbox does **not** aim to:

- Guarantee delivery or parsing of emails
- Handle HTML-only email formats
- Validate OTP correctness against upstream services
- Provide user accounts, sessions, or multi-tenant policies
- Persist or analyze long-term inbox history
- Prevent abuse beyond basic routing/auth checks
