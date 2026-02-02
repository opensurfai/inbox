const ID_LEN = 12;
const SIG_LEN = 6;

const BASE32 = 'abcdefghijklmnopqrstuvwxyz234567';

export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  let r = 0;
  for (let i = 0; i < a.length; i++) {
    r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return r === 0;
}

function base32Encode(bytes: Uint8Array): string {
  let out = '';
  let buffer = 0;
  let bits = 0;

  for (let i = 0; i < bytes.length; i++) {
    buffer = (buffer << 8) | bytes[i]!;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      out += BASE32[(buffer >>> bits) & 31]!;
    }
  }

  if (bits > 0) {
    out += BASE32[(buffer << (5 - bits)) & 31]!;
  }

  return out;
}

function randomBase32(len: number): string {
  const byteLen = Math.ceil((len * 5) / 8);
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  return base32Encode(bytes).slice(0, len);
}

async function hmacSha256(secret: string, msg: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { hash: 'SHA-256', name: 'HMAC' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(msg));
  return new Uint8Array(sig);
}

async function hmacSha256Base32(secret: string, msg: string): Promise<string> {
  const sigBytes = await hmacSha256(secret, msg);
  return base32Encode(sigBytes);
}

export async function createInbox(secret: string) {
  const inboxId = randomBase32(ID_LEN);
  const sigFull = await hmacSha256Base32(secret, inboxId);
  const sig = sigFull.slice(0, SIG_LEN);
  const inboxKey = `${inboxId}${sig}`;
  return { inboxId, inboxKey };
}

export async function verifyInboxKey(secret: string, inputKey: string): Promise<boolean> {
  const expectedLen = ID_LEN + SIG_LEN;
  if (inputKey.length !== expectedLen) {
    return false;
  }

  // strict charset: lowercase letters + digits only (base32 alphabet)
  if (!/^[2-7a-z]+$/.test(inputKey)) {
    return false;
  }

  const id = inputKey.slice(0, ID_LEN);
  const sig = inputKey.slice(ID_LEN);

  const sigFull = await hmacSha256Base32(secret, id);
  const expected = sigFull.slice(0, SIG_LEN);

  return timingSafeEqual(sig, expected);
}

export async function apiKeyFromInboxId(secret: string, inboxId: string): Promise<string> {
  // keep API keys base64url if you like; they’re not embedded in email addresses
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { hash: 'SHA-256', name: 'HMAC' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`api:${inboxId}`));
  // base64url output is fine for HTTP header usage
  return base64Url(new Uint8Array(sig));
}

function base64Url(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i++) {
    s += String.fromCharCode(bytes[i]!);
  }
  const b64 = btoa(s);
  return b64.replaceAll('+', '-').replaceAll('/', '_').replaceAll(/=+$/g, '');
}

export function inboxKeyFromSender(sender: string): string {
  const s = sender.trim().toLowerCase();
  const m = s.match(/<?([2-7a-z]+)@opensurf\.io>?$/i);
  return m ? m[1]!.toLowerCase() : 'unknown';
}

export function inboxIdFromKey(routingKey: string): string {
  return routingKey.slice(0, ID_LEN);
}
