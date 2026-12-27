import { getSupabaseBrowserClient } from '@/lib/supabaseClient';

const pendingActivityKey = (userId) => `pending-quiz-activity:${userId}`;

export async function recordQuizAnswerActivity(userId) {
  if (!userId) return;
  const key = pendingActivityKey(userId);
  const marker = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  localStorage.setItem(key, marker);
  await syncPendingQuizActivity(userId);
}

export async function syncPendingQuizActivity(userId) {
  if (!userId) return;
  const key = pendingActivityKey(userId);
  const marker = localStorage.getItem(key);
  if (!marker) return;

  const supabase = getSupabaseBrowserClient();
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  if (data?.session?.user?.id !== userId) return;

  const response = await fetch('/api/quiz-activity', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${data.session.access_token}`,
    },
    body: '{}',
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new Error(result.error || `Server returned ${response.status} while syncing quiz activity.`);
  }

  if (localStorage.getItem(key) === marker) localStorage.removeItem(key);
}
