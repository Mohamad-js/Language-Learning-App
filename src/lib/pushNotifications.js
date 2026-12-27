import { getSupabaseBrowserClient } from '@/lib/supabaseClient';

const PUSH_WORKER_URL = '/notification-worker.js';
const PUSH_WORKER_SCOPE = '/notification-worker/';

async function subscriptionRequestHeaders() {
  const headers = { 'Content-Type': 'application/json' };
  const supabase = getSupabaseBrowserClient();
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  const token = data?.session?.access_token;
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export async function getPushServiceWorker() {
  if (!('serviceWorker' in navigator)) {
    throw new Error('Service workers are not supported in this browser.');
  }

  const registration = await navigator.serviceWorker.register(PUSH_WORKER_URL, {
    scope: PUSH_WORKER_SCOPE,
    updateViaCache: 'none',
  });
  if (registration.active?.state === 'activated') return registration;

  const worker = registration.installing || registration.waiting || registration.active;
  if (!worker) throw new Error('The notification service worker did not start.');

  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      cleanup();
      reject(new Error('The notification service worker did not activate after 15 seconds.'));
    }, 15000);
    const cleanup = () => {
      clearTimeout(timeout);
      worker.removeEventListener('statechange', onStateChange);
    };
    const onStateChange = () => {
      if (worker.state === 'activated') {
        cleanup();
        resolve(registration);
      } else if (worker.state === 'redundant') {
        cleanup();
        reject(new Error('The notification service worker could not be installed.'));
      }
    };
    worker.addEventListener('statechange', onStateChange);
    onStateChange();
  });
}

export async function registerPush() {
  if (!('serviceWorker' in navigator)) {
    alert('Service workers are not supported.');
    return;
  }

  const registration = await getPushServiceWorker();

  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(
      process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
    ),
  });

  // send subscription to your API
  await fetch('/api/save-subscription', {
    method: 'POST',
    body: JSON.stringify(subscription),
    headers: await subscriptionRequestHeaders(),
  });

  alert('Push notifications enabled!');
}

export async function savePushSubscription(currentSubscription = null) {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    throw new Error('Background notifications are not supported in this browser.');
  }

  const registration = await getPushServiceWorker();
  let subscription = currentSubscription || await registration.pushManager.getSubscription();
  if (!subscription) {
    const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!vapidKey) throw new Error('Push notifications are not configured for this app.');
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidKey),
    });
  }

  const response = await fetch('/api/save-subscription', {
    method: 'POST',
    headers: await subscriptionRequestHeaders(),
    body: JSON.stringify(subscription.toJSON ? subscription.toJSON() : subscription),
  });
  if (!response.ok) throw new Error('Could not save your notification settings.');
  return subscription;
}

// helper
function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replace(/-/g, '+')
    .replace(/_/g, '/');
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}
