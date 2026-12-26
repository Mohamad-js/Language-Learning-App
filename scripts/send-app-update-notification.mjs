import { execFileSync } from 'node:child_process';
import versionData from '../src/app/lib/version.json' with { type: 'json' };

if (process.env.VERCEL_ENV !== 'production') {
  console.info('Skipping Seleno Update broadcast outside a production Vercel build.');
  process.exit(0);
}

const versionFile = 'src/app/lib/version.json';
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL || 'ghazal-english-app.vercel.app';
const origin = host.startsWith('http') ? host : `https://${host}`;
let previousVersion;
try {
  const response = await fetch(new URL('/api/app-version', origin), {
    cache: 'no-store',
    signal: AbortSignal.timeout(10000),
  });
  if (response.ok) previousVersion = (await response.json()).version;
} catch {
  // The Git comparison below provides a fallback for the first deployment of this endpoint.
}

if (!previousVersion) {
  const previousRevision = process.env.VERCEL_GIT_PREVIOUS_SHA || 'HEAD^';
  try {
    const previousVersionJson = execFileSync(
      'git',
      ['show', `${previousRevision}:${versionFile}`],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }
    );
    previousVersion = JSON.parse(previousVersionJson).version;
  } catch {
    console.info(`Skipping Seleno Update broadcast. Could not determine the previously deployed app version.`);
    process.exit(0);
  }
}

if (previousVersion === versionData.version) {
  console.info(`Skipping Seleno Update broadcast. App version is still ${versionData.version}.`);
  process.exit(0);
}

console.info(`App version changed from ${previousVersion} to ${versionData.version}. Sending Seleno Update.`);

const adminKey = process.env.PUSH_NOTIFICATION_ADMIN_KEY;
if (!adminKey) {
  console.error('Seleno Update was skipped. Set PUSH_NOTIFICATION_ADMIN_KEY in the Vercel production build environment.');
  process.exit(0);
}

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
    if (attempt < 3 && response.status >= 500 && details.includes('fetch failed')) {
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
