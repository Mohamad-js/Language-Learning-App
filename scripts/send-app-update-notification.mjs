import versionData from '../src/app/lib/version.json' with { type: 'json' };

if (process.env.VERCEL_ENV !== 'production') {
  console.info('Skipping Seleno Update broadcast outside a production Vercel build.');
  process.exit(0);
}

const adminKey = process.env.PUSH_NOTIFICATION_ADMIN_KEY;
if (!adminKey) {
  throw new Error('Set PUSH_NOTIFICATION_ADMIN_KEY in the Vercel production build environment.');
}

const host = process.env.VERCEL_PROJECT_PRODUCTION_URL || 'ghazal-english-app.vercel.app';
const origin = host.startsWith('http') ? host : `https://${host}`;
const releaseNotes = versionData.titles
  .map((title, index) => `${title}: ${versionData.updates[index] || ''}`)
  .filter((note) => !note.endsWith(': '));
const body = [`Version ${versionData.version}`, ...releaseNotes].join('\n');

const response = await fetch(new URL('/api/send-notification', origin), {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'x-notification-admin-key': adminKey,
  },
  body: JSON.stringify({
    title: 'Seleno Update',
    body,
    icon: '/logo-192.png',
    url: '/home',
  }),
  signal: AbortSignal.timeout(60000),
});

const result = await response.json().catch(() => ({}));
if (!response.ok) {
  throw new Error(`Seleno Update broadcast failed (HTTP ${response.status}). ${result.error || `${result.failed || 0} subscription(s) failed.`}`);
}

if (result.failed) {
  console.warn(`Seleno Update sent to ${result.sent} of ${result.total} subscribed device(s). ${result.failed} failed.`);
} else {
  console.info(`Seleno Update sent to ${result.sent} of ${result.total} subscribed device(s).`);
}
