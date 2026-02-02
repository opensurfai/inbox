import { describe, expect, test } from 'bun:test';

import {
  apiKeyFromInboxId,
  createInbox,
  inboxIdFromKey,
  inboxKeyFromSender,
  timingSafeEqual,
  verifyInboxKey,
} from './routing.js';

describe('timingSafeEqual', () => {
  test('returns true for equal strings', () => {
    expect(timingSafeEqual('abc', 'abc')).toBe(true);
  });

  test('returns false for different lengths', () => {
    expect(timingSafeEqual('abc', 'ab')).toBe(false);
  });

  test('returns false for different strings', () => {
    expect(timingSafeEqual('abc', 'abd')).toBe(false);
  });
});

describe('createInbox / verifyInboxKey', () => {
  test('creates valid inbox id and key', async () => {
    const secret = 'secret';
    const { inboxId, inboxKey } = await createInbox(secret);

    expect(inboxId).toHaveLength(12);
    expect(inboxKey).toHaveLength(18);
    expect(inboxId).toMatch(/^[2-7a-z]+$/);
    expect(inboxKey).toMatch(/^[2-7a-z]+$/);
    await expect(verifyInboxKey(secret, inboxKey)).resolves.toBe(true);
    await expect(verifyInboxKey('other-secret', inboxKey)).resolves.toBe(false);
  });

  test('rejects invalid inbox keys', async () => {
    const secret = 'secret';
    await expect(verifyInboxKey(secret, 'short')).resolves.toBe(false);
    await expect(verifyInboxKey(secret, 'INVALIDINVALIDINVALID')).resolves.toBe(false);
  });
});

describe('apiKeyFromInboxId', () => {
  test('returns base64url key', async () => {
    const secret = 'secret';
    const inboxId = 'abcdefghijklmnopqrstuvwxyz'.slice(0, 12);
    const key = await apiKeyFromInboxId(secret, inboxId);

    expect(key).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(key).not.toContain('=');
    await expect(apiKeyFromInboxId(secret, inboxId)).resolves.toBe(key);
    await expect(apiKeyFromInboxId('other-secret', inboxId)).resolves.not.toBe(key);
  });
});

describe('inboxKeyFromSender / inboxIdFromKey', () => {
  test('extracts inbox key from sender', () => {
    expect(inboxKeyFromSender('abcde234@opensurf.io')).toBe('abcde234');
    expect(inboxKeyFromSender('<AbCde234@opensurf.io>')).toBe('abcde234');
    expect(inboxKeyFromSender('invalid@other.com')).toBe('unknown');
  });

  test('extracts inbox id prefix', () => {
    expect(inboxIdFromKey('abcdefghijklmnop')).toBe('abcdefghijkl');
  });
});
