import alchemy from 'alchemy';
import {
  AccountId,
  CustomDomain,
  DurableObjectNamespace,
  EmailCatchAll,
  EmailRouting,
  RateLimit,
  Worker,
  Zone,
} from 'alchemy/cloudflare';

import { EmailInbox } from './inbox.js';

const app = await alchemy('opensurf-inbox', {
  password: process.env.ALCHEMY_PASSWORD,
});

const accountId = await AccountId();
const inboxDomain = process.env.EMAIL_INBOX_DOMAIN ?? 'opensurf.io';

const zone = await Zone('zone', {
  accountId,
  name: inboxDomain,
});

const inbox = DurableObjectNamespace<EmailInbox>('email-inbox', {
  className: 'EmailInbox',
});

const createRateLimit = RateLimit({
  namespace_id: 1001,
  simple: { limit: 2, period: 60 },
});

export const worker = await Worker('worker', {
  accountId,
  entrypoint: './bin/worker.js',
  noBundle: true,
  bindings: {
    CREATE_RATE_LIMIT: createRateLimit,
    EMAIL_INBOX: inbox,
    EMAIL_INBOX_DOMAIN: inboxDomain,
    EMAIL_INBOX_SECRET: alchemy.secret(process.env.EMAIL_INBOX_SECRET),
  },
  observability: {
    enabled: true,
    logs: {
      enabled: true,
      headSamplingRate: 1,
      invocationLogs: false,
    },
  },
});

await CustomDomain('worker-custom-domain', {
  name: inboxDomain,
  workerName: worker.name,
  zoneId: zone.id,
});

await EmailRouting('email-routing', {
  enabled: true,
  skipWizard: true,
  zone,
});

await EmailCatchAll('email-catch-all', {
  actions: [{ type: 'worker', value: [worker.name] }],
  enabled: true,
  zone,
});

console.log(`Worker deployed at: ${worker.url}`);

app.finalize();
