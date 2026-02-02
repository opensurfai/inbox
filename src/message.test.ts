import { describe, expect, test } from 'bun:test';

import { extractTextPlain, senderFromRawEmail } from './message.js';

describe('extractTextPlain', () => {
  test('returns raw when no headers present', () => {
    expect(extractTextPlain('hello')).toBe('hello');
  });

  test('decodes quoted-printable', () => {
    const raw =
      'Content-Type: text/plain\r\n' +
      'Content-Transfer-Encoding: quoted-printable\r\n' +
      '\r\n' +
      'hello=20world=0Aline';
    expect(extractTextPlain(raw)).toBe('hello world\nline');
  });

  test('decodes base64', () => {
    const body = btoa('hello');
    const raw =
      'Content-Type: text/plain\r\n' + 'Content-Transfer-Encoding: base64\r\n' + '\r\n' + body;
    expect(extractTextPlain(raw)).toBe('hello');
  });

  test('extracts text/plain part from multipart', () => {
    const body = btoa('hello from part');
    const raw =
      'Content-Type: multipart/mixed; boundary="b"\r\n' +
      '\r\n' +
      '--b\r\n' +
      'Content-Type: text/html\r\n' +
      '\r\n' +
      '<h1>ignored</h1>\r\n' +
      '--b\r\n' +
      'Content-Type: text/plain\r\n' +
      'Content-Transfer-Encoding: base64\r\n' +
      '\r\n' +
      body +
      '\r\n' +
      '--b--';

    expect(extractTextPlain(raw)).toBe('hello from part');
  });
});

describe('senderFromRawEmail', () => {
  test('extracts sender from top-level From header', () => {
    const raw = 'From: "Jane Doe" <jane@example.com>\r\n\r\nHello';
    expect(senderFromRawEmail(raw)).toEqual({
      email: 'jane@example.com',
      name: 'Jane Doe',
      source: 'top',
    });
  });

  test('extracts sender from nested rfc822 part', () => {
    const raw =
      'Content-Type: multipart/mixed; boundary="b"\r\n' +
      '\r\n' +
      '--b\r\n' +
      'Content-Type: message/rfc822\r\n' +
      '\r\n' +
      'From: Nested <nested@example.com>\r\n' +
      '\r\n' +
      'Body\r\n' +
      '--b--';

    expect(senderFromRawEmail(raw)).toEqual({
      email: 'nested@example.com',
      name: 'Nested',
      source: 'rfc822',
    });
  });

  test('handles missing From header', () => {
    const raw = 'Subject: No sender\r\n\r\nBody';
    expect(senderFromRawEmail(raw)).toEqual({
      email: null,
      name: null,
      source: 'top',
    });
  });
});
