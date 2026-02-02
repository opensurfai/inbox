import { describe, expect, mock, test } from 'bun:test';

import type { OtpEntry } from './inbox.js';

mock.module('cloudflare:workers', () => ({
  DurableObject: class {
    ctx: any;

    constructor(ctx: any) {
      this.ctx = ctx;
    }
  },
}));

const { EmailInbox } = await import('./inbox.js');

type StorageState = {
  data: Map<string, unknown>;
  alarm: number | null;
  setAlarmCalls: number[];
  deleteAlarmCalls: number;
};

function createStorage(initial: Record<string, unknown> = {}) {
  const state: StorageState = {
    data: new Map(Object.entries(initial)),
    alarm: null,
    setAlarmCalls: [],
    deleteAlarmCalls: 0,
  };

  return {
    state,
    async get<T>(key: string) {
      return state.data.get(key) as T | undefined;
    },
    async put(key: string, value: unknown) {
      state.data.set(key, value);
    },
    async delete(key: string) {
      state.data.delete(key);
    },
    async setAlarm(value: number) {
      state.alarm = value;
      state.setAlarmCalls.push(value);
    },
    async deleteAlarm() {
      state.alarm = null;
      state.deleteAlarmCalls += 1;
    },
  };
}

function createInbox(storage: ReturnType<typeof createStorage>) {
  const ctx = { storage } as any;
  return new EmailInbox(ctx, {} as any);
}

describe('EmailInbox', () => {
  test('ingest stores fresh entries and sorts by receivedAt', async () => {
    const now = 1_700_000_000_000;
    const storage = createStorage({
      codes: [
        { code: 'old', expiresAt: now - 1, receivedAt: now - 10, sender: 'a' },
        {
          code: 'b',
          expiresAt: now + 10_000,
          receivedAt: now - 100,
          sender: 'b',
        },
      ] satisfies OtpEntry[],
    });
    const inbox = createInbox(storage);

    const entry: OtpEntry = {
      code: 'new',
      expiresAt: now + 60_000,
      receivedAt: now + 5,
      sender: 'c',
    };

    const originalNow = Date.now;
    Date.now = () => now;
    try {
      await inbox.ingest(entry);
    } finally {
      Date.now = originalNow;
    }

    const stored = (await storage.get<OtpEntry[]>('codes')) ?? [];
    expect(stored.map((e) => e.code)).toEqual(['new', 'b']);
    expect(storage.state.alarm).toBe(now + 10_000);
  });

  test('read filters expired entries and persists purge', async () => {
    const now = 1_700_000_000_000;
    const storage = createStorage({
      codes: [
        { code: 'old', expiresAt: now - 1, receivedAt: now - 10, sender: 'a' },
        {
          code: 'b',
          expiresAt: now + 10_000,
          receivedAt: now - 100,
          sender: 'b',
        },
      ] satisfies OtpEntry[],
    });
    const inbox = createInbox(storage);

    const originalNow = Date.now;
    Date.now = () => now;
    try {
      const fresh = await inbox.read();
      expect(fresh.map((e) => e.code)).toEqual(['b']);
    } finally {
      Date.now = originalNow;
    }

    const stored = (await storage.get<OtpEntry[]>('codes')) ?? [];
    expect(stored.map((e) => e.code)).toEqual(['b']);
  });

  test('readMostRecent filters by sender and deletes after read', async () => {
    const now = 1_700_000_000_000;
    const storage = createStorage({
      codes: [
        {
          code: 'a',
          expiresAt: now + 10_000,
          receivedAt: now - 100,
          sender: 'a@x.com',
        },
        {
          code: 'b',
          expiresAt: now + 10_000,
          receivedAt: now - 10,
          sender: 'b@x.com',
        },
      ] satisfies OtpEntry[],
    });
    const inbox = createInbox(storage);

    const originalNow = Date.now;
    Date.now = () => now;
    try {
      const picked = await inbox.readMostRecent('@x.com');
      expect(picked?.code).toBe('b');
    } finally {
      Date.now = originalNow;
    }

    const stored = (await storage.get<OtpEntry[]>('codes')) ?? [];
    expect(stored.map((e) => e.code)).toEqual(['a']);
  });

  test('readMostRecent clears storage and alarm when last entry read', async () => {
    const now = 1_700_000_000_000;
    const storage = createStorage({
      codes: [
        {
          code: 'a',
          expiresAt: now + 10_000,
          receivedAt: now - 100,
          sender: 'a',
        },
      ],
    });
    const inbox = createInbox(storage);

    const originalNow = Date.now;
    Date.now = () => now;
    try {
      const picked = await inbox.readMostRecent();
      expect(picked?.code).toBe('a');
    } finally {
      Date.now = originalNow;
    }

    expect(await storage.get('codes')).toBeUndefined();
    expect(storage.state.deleteAlarmCalls).toBe(1);
  });

  test('alarm purges expired and sets next alarm', async () => {
    const now = 1_700_000_000_000;
    const storage = createStorage({
      codes: [
        { code: 'old', expiresAt: now - 1, receivedAt: now - 10, sender: 'a' },
        {
          code: 'b',
          expiresAt: now + 10_000,
          receivedAt: now - 100,
          sender: 'b',
        },
        {
          code: 'c',
          expiresAt: now + 5_000,
          receivedAt: now - 50,
          sender: 'c',
        },
      ] satisfies OtpEntry[],
    });
    const inbox = createInbox(storage);

    const originalNow = Date.now;
    Date.now = () => now;
    try {
      await inbox.alarm();
    } finally {
      Date.now = originalNow;
    }

    const stored = (await storage.get<OtpEntry[]>('codes')) ?? [];
    expect(stored.map((e) => e.code)).toEqual(['b', 'c']);
    expect(storage.state.alarm).toBe(now + 5_000);
  });

  test('alarm clears when nothing remains', async () => {
    const now = 1_700_000_000_000;
    const storage = createStorage({
      codes: [{ code: 'old', expiresAt: now - 1, receivedAt: now - 10, sender: 'a' }],
    });
    const inbox = createInbox(storage);

    const originalNow = Date.now;
    Date.now = () => now;
    try {
      await inbox.alarm();
    } finally {
      Date.now = originalNow;
    }

    expect(await storage.get('codes')).toBeUndefined();
    expect(storage.state.deleteAlarmCalls).toBe(1);
  });
});
