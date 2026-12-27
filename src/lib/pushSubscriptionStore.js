import { createSupabaseServerClient } from '@/lib/supabaseServer';

const tableName =
  process.env.SUPABASE_PUSH_SUBSCRIPTIONS_TABLE || 'push_subscriptions';

function validateSubscription(subscription) {
  if (!subscription || typeof subscription !== 'object') {
    throw new Error('Subscription must be an object.');
  }

  if (!subscription.endpoint || typeof subscription.endpoint !== 'string') {
    throw new Error('Subscription endpoint is missing.');
  }

  if (
    !subscription.keys ||
    typeof subscription.keys.p256dh !== 'string' ||
    typeof subscription.keys.auth !== 'string'
  ) {
    throw new Error('Subscription keys are missing.');
  }

  return {
    endpoint: subscription.endpoint,
    expirationTime: subscription.expirationTime ?? null,
    keys: {
      p256dh: subscription.keys.p256dh,
      auth: subscription.keys.auth,
    },
  };
}

function tablePath(searchParams) {
  return `/${tableName}${searchParams ? `?${searchParams}` : ''}`;
}

async function getSubscriptionCount(client) {
  const params = new URLSearchParams({ select: 'endpoint' });
  const { headers } = await client.request(tablePath(params), {
    headers: {
      Prefer: 'count=exact',
      Range: '0-0',
    },
  });
  const contentRange = headers.get('content-range');
  const count = contentRange?.split('/')?.[1];

  return Number.isFinite(Number(count)) ? Number(count) : 0;
}

export async function upsertSubscription(subscription, metadata = {}) {
  const normalized = validateSubscription(subscription);
  const client = createSupabaseServerClient();
  const now = new Date().toISOString();
  const params = new URLSearchParams({ on_conflict: 'endpoint' });
  const record = {
    endpoint: normalized.endpoint,
    subscription: normalized,
    user_agent: metadata.userAgent || null,
    updated_at: now,
  };
  if (metadata.userId) record.user_id = metadata.userId;
  if (typeof metadata.isAdmin === 'boolean') record.is_admin = metadata.isAdmin;

  const { data } = await client.request(tablePath(params), {
    method: 'POST',
    headers: {
      Prefer: 'resolution=merge-duplicates,return=representation',
    },
    body: JSON.stringify(record),
  });

  return {
    subscription: data?.[0]?.subscription || normalized,
    count: await getSubscriptionCount(client),
  };
}

export async function getReminderSubscriptions() {
  const client = createSupabaseServerClient();
  const params = new URLSearchParams({
    select: 'endpoint,subscription,user_id,last_quiz_reminder_at',
    user_id: 'not.is.null',
  });
  const { data } = await client.request(tablePath(params));
  return Array.isArray(data) ? data.filter((item) => item.subscription && item.user_id) : [];
}

export async function updateQuizReminderSentAt(endpoint, sentAt) {
  const client = createSupabaseServerClient();
  const params = new URLSearchParams({ endpoint: `eq.${endpoint}` });
  await client.request(tablePath(params), {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ last_quiz_reminder_at: sentAt }),
  });
}

export async function getAdminSubscriptions() {
  const client = createSupabaseServerClient();
  const params = new URLSearchParams({
    select: 'endpoint,subscription',
    is_admin: 'eq.true',
  });
  const { data } = await client.request(tablePath(params));
  return Array.isArray(data) ? data.filter((item) => item.subscription) : [];
}

export async function getAllSubscriptions() {
  const client = createSupabaseServerClient();
  const params = new URLSearchParams({ select: 'subscription' });
  let data;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      ({ data } = await client.request(tablePath(params)));
      break;
    } catch (error) {
      if (error.message !== 'fetch failed' && error.cause?.message !== 'fetch failed' || attempt === 2) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)));
    }
  }

  return Array.isArray(data)
    ? data.map((item) => item.subscription).filter(Boolean)
    : [];
}

export async function deleteSubscription(endpoint) {
  if (!endpoint) return { removed: false, count: 0 };

  const client = createSupabaseServerClient();
  const params = new URLSearchParams({
    endpoint: `eq.${endpoint}`,
    select: 'endpoint',
  });

  const { data } = await client.request(tablePath(params), {
    method: 'DELETE',
    headers: {
      Prefer: 'return=representation',
    },
  });

  return {
    removed: Array.isArray(data) && data.length > 0,
    count: await getSubscriptionCount(client),
  };
}
