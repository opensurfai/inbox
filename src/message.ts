function decodeQuotedPrintable(input: string): string {
  let s = input.replaceAll('\r\n', '\n');

  s = s.replaceAll('=\n', '');
  s = s.replaceAll(/=([\dA-Fa-f]{2})/g, (_, hex) => String.fromCharCode(Number.parseInt(hex, 16)));

  return s;
}

function decodeBase64(input: string): string {
  try {
    return atob(input.replaceAll(/\s+/g, ''));
  } catch {
    return '';
  }
}

function parseHeaders(block: string): Record<string, string> {
  const headers: Record<string, string> = {};
  const lines = block.split('\n');

  let current = '';
  for (const line of lines) {
    if (/^\s/.test(line) && current) {
      headers[current] += ' ' + line.trim();
    } else {
      const i = line.indexOf(':');
      if (i > 0) {
        current = line.slice(0, i).toLowerCase();
        headers[current] = line.slice(i + 1).trim();
      }
    }
  }
  return headers;
}

export function extractTextPlain(raw: string): string {
  const sep = raw.indexOf('\r\n\r\n');
  if (sep === -1) {
    return raw;
  }

  const headerBlock = raw.slice(0, sep);
  const body = raw.slice(sep + 4);

  const headers = parseHeaders(headerBlock);
  const ct = headers['content-type'] ?? '';

  if (!ct.startsWith('multipart/')) {
    const cte = headers['content-transfer-encoding'] ?? '';
    if (cte.includes('quoted-printable')) {
      return decodeQuotedPrintable(body);
    }
    if (cte.includes('base64')) {
      return decodeBase64(body);
    }
    return body;
  }

  const boundaryMatch = ct.match(/boundary="?([^"]+)"?/i);
  if (!boundaryMatch) {
    return body;
  }

  const boundary = boundaryMatch[1];
  const parts = body.split(`--${boundary}`);

  for (const part of parts) {
    const i = part.indexOf('\r\n\r\n');
    if (i === -1) {
      continue;
    }

    const pHeaders = parseHeaders(part.slice(0, i));
    const pBody = part.slice(i + 4);

    if ((pHeaders['content-type'] ?? '').startsWith('text/plain')) {
      const cte = pHeaders['content-transfer-encoding'] ?? '';
      if (cte.includes('quoted-printable')) {
        return decodeQuotedPrintable(pBody);
      }
      if (cte.includes('base64')) {
        return decodeBase64(pBody);
      }
      return pBody;
    }
  }

  return body;
}

// senderFromRawEmail.ts
export type ParsedSender = {
  email: string | null;
  name: string | null;
  source: 'rfc822' | 'top';
};

function splitHeaderBody(raw: string): { body: string; headerBlock: string } | null {
  const s = raw;
  const i = s.indexOf('\r\n\r\n');
  if (i !== -1) {
    return { body: s.slice(i + 4), headerBlock: s.slice(0, i) };
  }
  const j = s.indexOf('\n\n');
  if (j !== -1) {
    return { body: s.slice(j + 2), headerBlock: s.slice(0, j) };
  }
  return null;
}

function extractEmail(addr: string): {
  email: string | null;
  name: string | null;
} {
  const s = addr.trim();

  // "Name <email@x>"
  const m1 = s.match(/^(.*)<([^>]+)>$/);
  if (m1) {
    const name = m1[1]!.trim().replaceAll(/^"|"$/g, '') || null;
    const email = m1[2]!.trim();
    return { email: email || null, name };
  }

  // bare email
  const m2 = s.match(/[\w%+.-]+@[\d.a-z-]+\.[a-z]{2,}/i);
  if (m2) {
    return { email: m2[0]!.trim(), name: null };
  }

  return { email: null, name: null };
}

function boundaryFromContentType(ct: string): string | null {
  const m = ct.match(/boundary="?([^"]+)"?/i);
  return m ? m[1]! : null;
}

function findRfc822Part(rawBody: string, boundary: string): string | null {
  const parts = rawBody.split(`--${boundary}`);
  for (const part of parts) {
    const split = splitHeaderBody(part);
    if (!split) {
      continue;
    }
    const h = parseHeaders(split.headerBlock);
    const ct = (h['content-type'] ?? '').toLowerCase();
    if (ct.startsWith('message/rfc822')) {
      // The body of this part is the raw nested message (headers+body)
      return split.body.trim();
    }
  }
  return null;
}

export function senderFromRawEmail(raw: string): ParsedSender {
  const topSplit = splitHeaderBody(raw);
  if (!topSplit) {
    return { email: null, name: null, source: 'top' };
  }

  const topHeaders = parseHeaders(topSplit.headerBlock);
  const topCt = topHeaders['content-type'] ?? '';
  const b = boundaryFromContentType(topCt);

  if (b) {
    const nested = findRfc822Part(topSplit.body, b);
    if (nested) {
      const nestedSplit = splitHeaderBody(nested);
      if (nestedSplit) {
        const nestedHeaders = parseHeaders(nestedSplit.headerBlock);
        const from = nestedHeaders['from'] ?? '';
        const parsed = extractEmail(from);
        return { ...parsed, source: 'rfc822' };
      }
    }
  }

  const from = topHeaders['from'] ?? '';
  const parsed = extractEmail(from);
  return { ...parsed, source: 'top' };
}
