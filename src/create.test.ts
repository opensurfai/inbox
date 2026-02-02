import { describe, expect, test } from 'bun:test';

import { create } from './create.js';

function createEnv(options: { success: boolean }) {
  return {
    EMAIL_INBOX_SECRET: 'secret',
    EMAIL_INBOX_DOMAIN: 'opensurf.io',
    CREATE_RATE_LIMIT: {
      limit: async () => ({ success: options.success }),
    },
  } as unknown as Env;
}

describe('create', () => {
  test('returns 429 when rate limit exceeded', async () => {
    const env = createEnv({ success: false });
    const res = await create(new Request('https://example.com'), env);
    expect(res.status).toBe(429);
  });

  test('returns JSON when requested', async () => {
    const env = createEnv({ success: true });
    const res = await create(
      new Request('https://example.com', {
        headers: { Accept: 'application/json' },
      }),
      env,
    );

    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      apiKey: string;
      domain: string;
      inboxAddress: string;
      inboxKey: string;
      usage: string;
    };
    expect(data.inboxAddress).toMatch(/@opensurf\.io$/);
    expect(data.inboxKey).toMatch(/^[2-7a-z]{18}$/);
    expect(data.apiKey).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(data.usage).toContain('opensurf.io');
  });

  test('returns HTML by default', async () => {
    const env = createEnv({ success: true });
    const res = await create(new Request('https://example.com'), env);
    const body = await res.text();

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');
    expect(body).toContain('<h1>Inbox created</h1>');
    expect(body).toContain('code-block');
  });
});
