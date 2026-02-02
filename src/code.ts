import { apiKeyFromInboxId, inboxIdFromKey, timingSafeEqual, verifyInboxKey } from './routing.js';

export async function code(req: Request, env: Env, inboxKey: string) {
  const secret = env.EMAIL_INBOX_SECRET;
  const url = new URL(req.url);
  const sender = url.searchParams.get('sender') ?? '';

  const verified = await verifyInboxKey(secret, inboxKey);
  if (!verified) {
    return new Response('Bad Request', { status: 400 });
  }

  const auth = req.headers.get('authorization') ?? '';
  const presented = auth.slice(7).trim();
  if (!presented) {
    return new Response('Unauthorized', { status: 401 });
  }

  const inboxId = inboxIdFromKey(inboxKey);
  const expected = await apiKeyFromInboxId(secret, inboxId);
  if (!timingSafeEqual(presented, expected)) {
    return new Response('Unauthorized', { status: 401 });
  }

  const stub = env.EMAIL_INBOX.get(env.EMAIL_INBOX.idFromName(inboxId));
  const code = await stub.readMostRecent(sender);
  return Response.json(code?.code ?? null);
}
