import type { OtpEntry } from './inbox.js';

import { extractTextPlain, senderFromRawEmail } from './message.js';
import { inboxIdFromKey, inboxKeyFromSender, verifyInboxKey } from './routing.js';

const OTP_TTL_MS = 60_000;

export async function ingest(message: ForwardableEmailMessage, env: Env) {
  const secret = env.EMAIL_INBOX_SECRET;
  const inboxKey = inboxKeyFromSender(message.to);
  const verified = await verifyInboxKey(secret, inboxKey);
  if (!verified) {
    console.log(`invalid routing key: "${inboxKey}", skipping message`);
    return;
  }

  const raw = await new Response(message.raw).text();
  const sender = senderFromRawEmail(raw).email ?? '';
  const text = extractTextPlain(raw);
  const pattern = /\b(\d{4,8}|\d{3}\s\d{3})\b/;
  const match = text.match(pattern);
  const code = (match?.[1] ?? '').replaceAll(' ', '') || null;

  if (!code) {
    console.log('no code found, skipping');
    return;
  }

  const now = Date.now();
  const expiresAt = now + OTP_TTL_MS;
  const receivedAt = now;
  const entry: OtpEntry = { code, expiresAt, receivedAt, sender };

  const inboxId = inboxIdFromKey(inboxKey);
  const stub = env.EMAIL_INBOX.get(env.EMAIL_INBOX.idFromName(inboxId));
  await stub.ingest(entry);
  console.log('ingested otp', inboxId, sender, receivedAt);
}
