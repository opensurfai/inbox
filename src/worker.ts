import { code } from './code.js';
import { create } from './create.js';
import { home } from './home.js';
import { ingest } from './ingest.js';

export { EmailInbox } from './inbox.js';

export default {
  async email(message, env: Env): Promise<void> {
    await ingest(message, env);
  },

  async fetch(req, env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/' || url.pathname === '') {
      return home();
    }
    const [p1, p2, p3, ...rest] = url.pathname.slice(1).split('/');
    if (p1 === 'inbox' && p2 === 'create' && p3 === undefined) {
      return create(req, env);
    }
    if (p1 === 'inbox' && p2 && p3 === 'otp' && rest.length === 0) {
      return code(req, env, p2);
    }
    return new Response('not found', { status: 404 });
  },
} satisfies ExportedHandler<Env>;
