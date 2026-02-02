import { wrapHtml } from './markdown.js';
import { apiKeyFromInboxId, createInbox } from './routing.js';

function getUsageCode(key: string, inbox: string, domain: string) {
  return `async function fetchCode(key: string, inbox: string, sender = '') {
  const url = \`https://${domain}/inbox/\${inbox}/otp?sender=\${sender}\`;
  const res = await fetch(url, { headers: { Authorization: \`Bearer \${key}\` } });
  return res.json().catch(() => null);
}

async function waitForCode(key: string, inbox: string, sender = '') {
  while (true) {
    const code = await fetchCode(key, inbox, sender);
    if (code) {
      return code;
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
}

const key = '${key}';
const inbox = '${inbox}';
console.log('Waiting for code...');
const code = await waitForCode(key, inbox);
console.log(code);
`;
}

function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export async function create(req: Request, env: Env) {
  const key = req.headers.get('CF-Connecting-IP') || 'unknown';
  const { success } = await env.CREATE_RATE_LIMIT.limit({ key });
  if (!success) {
    return new Response('Too Many Requests', { status: 429 });
  }
  const secret = env.EMAIL_INBOX_SECRET;
  const { inboxId, inboxKey } = await createInbox(secret);
  const apiKey = await apiKeyFromInboxId(secret, inboxId);
  const domain = env.EMAIL_INBOX_DOMAIN;
  const usage = getUsageCode(apiKey, inboxKey, domain);
  const inboxAddress = `${inboxKey}@${domain}`;
  const accept = req.headers.get('accept') ?? '';
  if (accept.includes('application/json')) {
    return Response.json({
      apiKey,
      domain,
      inboxAddress,
      inboxKey,
      usage,
    });
  }
  const html = wrapHtml(
    `<h1>Inbox created</h1>
    <ol>
      <li>Forward OTP emails to <code>${escapeHtml(inboxAddress)}</code></li>
      <li>Worker extracts code and stores for 60s</li>
      <li>Fetch it with a read-once API key</li>
    </ol>
    <h2>Keys</h2>
    <p>Inbox key</p>
    <div class="code-block" data-copy-label="Copy">
      <button class="copy-button" type="button">Copy</button>
      <pre><code class="language-text">${escapeHtml(inboxKey)}</code></pre>
    </div>
    <p>API key</p>
    <div class="code-block" data-copy-label="Copy">
      <button class="copy-button" type="button">Copy</button>
      <pre><code class="language-text">${escapeHtml(apiKey)}</code></pre>
    </div>
    <h2>TypeScript quickstart</h2>
    <div class="code-block" data-copy-label="Copy">
      <button class="copy-button" type="button">Copy</button>
      <pre><code class="language-ts">${escapeHtml(usage)}</code></pre>
    </div>
    <script>
      (function () {
        const blocks = document.querySelectorAll('.code-block');
        for (const block of blocks) {
          const button = block.querySelector('.copy-button');
          const code = block.querySelector('code');
          if (!button || !code) continue;
          button.addEventListener('click', async () => {
            try {
              await navigator.clipboard.writeText(code.textContent || '');
              button.textContent = 'Copied';
              window.setTimeout(() => {
                button.textContent = block.getAttribute('data-copy-label') || 'Copy';
              }, 1200);
            } catch {
              button.textContent = 'Failed';
            }
          });
        }
      })();
    </script>
    <style>
      .code-block {
        position: relative;
      }
      .code-block pre {
        padding: 8px 12px;
      }
      .copy-button {
        position: absolute;
        top: 10px;
        right: 10px;
        padding: 6px 10px;
        border: 1px solid #30363d;
        border-radius: 6px;
        background: #0d1117;
        color: #c9d1d9;
        cursor: pointer;
        font-size: 12px;
      }
      .copy-button:hover {
        border-color: #58a6ff;
        color: #58a6ff;
      }
    </style>`,
    'Inbox created',
  );
  return new Response(html, {
    headers: { 'content-type': 'text/html; charset=utf-8' },
  });
}
