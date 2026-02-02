import { describe, expect, test } from 'bun:test';

import { ingest } from './ingest.js';
import { createInbox } from './routing.js';

type StubEntry = {
  code: string;
  expiresAt: number;
  receivedAt: number;
  sender: string;
};

function createEnv(stub: { ingest: (entry: StubEntry) => Promise<void> }) {
  return {
    EMAIL_INBOX_SECRET: 'secret',
    EMAIL_INBOX: {
      idFromName: (name: string) => name,
      get: () => stub,
    },
  } as unknown as Env;
}

describe('ingest', () => {
  test('skips invalid routing keys', async () => {
    const calls: StubEntry[] = [];
    const env = createEnv({
      ingest: async (entry) => {
        calls.push(entry);
      },
    });

    await ingest(
      {
        to: 'invalid@opensurf.io',
        raw: 'From: a@b.com\r\n\r\nCode 1234',
      } as any,
      env,
    );

    expect(calls).toHaveLength(0);
  });

  test('ingests code from message', async () => {
    const calls: StubEntry[] = [];
    const env = createEnv({
      ingest: async (entry) => {
        calls.push(entry);
      },
    });

    const { inboxKey } = await createInbox(env.EMAIL_INBOX_SECRET);
    const raw = 'From: "Jane" <jane@example.com>\r\n\r\nYour code is 123 456';

    await ingest({ to: `${inboxKey}@opensurf.io`, raw } as any, env);

    expect(calls).toHaveLength(1);
    const entry = calls[0];
    expect(entry?.code).toBe('123456');
    expect(entry?.sender).toBe('jane@example.com');
    expect(entry!.expiresAt).toBeGreaterThan(entry!.receivedAt);
  });

  test('skips when no code present', async () => {
    const calls: StubEntry[] = [];
    const env = createEnv({
      ingest: async (entry) => {
        calls.push(entry);
      },
    });

    const { inboxKey } = await createInbox(env.EMAIL_INBOX_SECRET);
    const raw = 'From: test@example.com\r\n\r\nHello world';

    await ingest({ to: `${inboxKey}@opensurf.io`, raw } as any, env);

    expect(calls).toHaveLength(0);
  });
});
