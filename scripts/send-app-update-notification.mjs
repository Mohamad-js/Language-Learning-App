import versionData from '../src/app/lib/version.json' with { type: 'json' };

if (process.env.VERCEL_ENV !== 'production') {
  console.info('Skipping Seleno Update broadcast outside a production Vercel build.');
  process.exit(0);
}

const adminKey = process.env.PUSH_NOTIFICATION_ADMIN_KEY;
if (!adminKey) {
  console.error('Seleno Update was skipped. Set PUSH_NOTIFICATION_ADMIN_KEY in the Vercel production build environment.');
  process.exit(0);
}

const host = process.env.VERCEL_PROJECT_PRODUCTION_URL || 'ghazal-english-app.vercel.app';
const origin = host.startsWith('http') ? host : `https://${host}`;
const releaseNotes = versionData.titles
  .map((title, index) => `${title}: ${versionData.updates[index] || ''}`)
  .filter((note) => !note.endsWith(': '));
const body = [`Version ${versionData.version}`, ...releaseNotes].join('\n');

const requestBody = JSON.stringify({
  title: 'Seleno Update',
  body,
  icon: '/logo-192.png',
  url: '/home',
  tag: `seleno-update-${versionData.version}`,
});

for (let attempt = 1; attempt <= 3; attempt += 1) {
  try {
    const response = await fetch(new URL('/api/send-notification', origin), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-notification-admin-key': adminKey,
      },
      body: requestBody,
      signal: AbortSignal.timeout(30000),
    });
    const result = await response.json().catch(() => ({}));

    if (response.ok) {
      if (result.failed) {
        console.warn(`Seleno Update sent to ${result.sent} of ${result.total} subscribed device(s). ${result.failed} failed.`);
      } else {
        console.info(`Seleno Update sent to ${result.sent} of ${result.total} subscribed device(s).`);
      }
      process.exit(0);
    }

    const details = result.error || `${result.failed || 0} subscription(s) failed.`;
    if (attempt < 3 && response.status >= 500 && details.startsWith('fetch failed')) {
      console.warn(`Subscription service temporarily unavailable. Retrying (${attempt}/3).`);
      await new Promise((resolve) => setTimeout(resolve, 5000));
      continue;
    }

    console.error(`Seleno Update broadcast failed (HTTP ${response.status}). ${details}`);
    process.exit(0);
  } catch (error) {
    if (attempt < 3) {
      console.warn(`Could not reach the notification service. Retrying (${attempt}/3).`);
      await new Promise((resolve) => setTimeout(resolve, 5000));
      continue;
    }
    console.error(`Seleno Update broadcast was skipped after retries. ${error.message}`);
    process.exit(0);
  }
}
