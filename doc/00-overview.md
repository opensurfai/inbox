# @opensurf/inbox — Overview

## Purpose

`@opensurf/inbox` is a tiny **one-time-password inbox** for OpenSurf.

It accepts forwarded email, extracts an OTP, stores it briefly, and exposes a
read-once API for clients to fetch the latest code.

---

## What it is

`@opensurf/inbox` provides:

- Email ingestion via Cloudflare Email Routing
- A minimal OTP extractor (text/plain + regex)
- Durable Object storage with short TTL
- Read-once fetch API with HMAC-derived authorization
- A helper endpoint to create new inbox keys

---

## What it is not

This package does **not**:

- Act as a mailbox or email archive
- Validate OTPs against any service
- Store long-term user state or history
- Guarantee delivery or parsing success
- Provide complex authentication or policy

---

## Core flow

1. Email forwarded to `<inboxKey>@${EMAIL_INBOX_DOMAIN}` (defaults to `opensurf.io`)
2. Worker parses text/plain and extracts an OTP
3. OTP stored in a Durable Object with a short expiry
4. Client fetches `/inbox/:key/otp` with a Bearer token
5. OTP is returned once, then removed

---

## Document map

- **Inbox 01 — Principles and Non-Goals**
- **Inbox 02 — Routing and Identity**
- **Inbox 03 — Ingestion, Storage, and Expiry**
- **Inbox 04 — API, Security, and Operations**
