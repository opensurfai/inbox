import { describe, expect, test } from 'bun:test';

import { code } from './code.js';
import { apiKeyFromInboxId, createInbox } from './routing.js';

function createEnv(stub: { readMostRecent: (sender: string) => Promise<any> }) {
  return {
    EMAIL_INBOX_SECRET: 'secret',
    EMAIL_INBOX: {
      idFromName: (name: string) => name,
      get: () => stub,
    },
  } as unknown as Env;
}

describe('code', () => {
  test('rejects invalid inbox key', async () => {
    const env = createEnv({ readMostRecent: async () => null });
    const res = await code(new Request('https://example.com'), env, 'invalid');
    expect(res.status).toBe(400);
  });

  test('requires Authorization header', async () => {
    const env = createEnv({ readMostRecent: async () => null });
    const { inboxKey } = await createInbox(env.EMAIL_INBOX_SECRET);
    const res = await code(new Request('https://example.com'), env, inboxKey);
    expect(res.status).toBe(401);
  });

  test('rejects invalid API keys', async () => {
    const env = createEnv({ readMostRecent: async () => null });
    const { inboxKey } = await createInbox(env.EMAIL_INBOX_SECRET);
    const res = await code(
      new Request('https://example.com', {
        headers: { Authorization: 'Bearer wrong' },
      }),
      env,
      inboxKey,
    );
    expect(res.status).toBe(401);
  });

  test('returns most recent code and forwards sender', async () => {
    const readCalls: string[] = [];
    const env = createEnv({
      readMostRecent: async (sender: string) => {
        readCalls.push(sender);
        return { code: '654321' };
      },
    });

    const { inboxId, inboxKey } = await createInbox(env.EMAIL_INBOX_SECRET);
    const apiKey = await apiKeyFromInboxId(env.EMAIL_INBOX_SECRET, inboxId);

    const res = await code(
      new Request('https://example.com?sender=@example.com', {
        headers: { Authorization: `Bearer ${apiKey}` },
      }),
      env,
      inboxKey,
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as string | null;
    expect(body).toBe('654321');
    expect(readCalls).toEqual(['@example.com']);
  });
});
