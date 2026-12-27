import webpush from 'web-push';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import {
  deleteSubscription,
  getReminderSubscriptions,
  updateQuizReminderSentAt,
} from '@/lib/pushSubscriptionStore';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret || request.headers.get('authorization') !== `Bearer ${cronSecret}`) {
    return Response.json({ success: false, error: 'Unauthorized.' }, { status: 401 });
  }

  try {
    const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    const privateKey = process.env.VAPID_PRIVATE_KEY;
    if (!publicKey || !privateKey) throw new Error('VAPID keys are not configured.');

    webpush.setVapidDetails(
      process.env.VAPID_SUBJECT || 'mailto:mohamadgomar1997@gmail.com',
      publicKey,
      privateKey
    );

    const subscriptions = await getReminderSubscriptions();
    if (subscriptions.length === 0) {
      return Response.json({ success: true, sent: 0, skipped: 0 });
    }

    const client = createSupabaseServerClient();
    const { data: activity } = await client.request('/quiz_activity?select=user_id,last_activity_at');
    const activityByUser = new Map(
      (Array.isArray(activity) ? activity : []).map((item) => [item.user_id, item.last_activity_at])
    );

    const now = Date.now();
    const cutoff = now - 24 * 60 * 60 * 1000;
    const recentResultsParams = new URLSearchParams({
      select: 'user_id,taken_at',
      taken_at: `gte.${new Date(cutoff).toISOString()}`,
    });
    const { data: recentResults } = await client.request(`/quiz_results?${recentResultsParams}`);
    const usersWithRecentCompletedQuiz = new Set(
      (Array.isArray(recentResults) ? recentResults : []).map((item) => item.user_id)
    );

    const payload = JSON.stringify({
      title: 'Seleno Reminder',
      body: "Long time no see! Let's practice some quizzes :)",
      icon: '/logo-192.png',
      url: '/quiz',
      tag: `seleno-quiz-reminder-${new Date(now).toISOString().slice(0, 10)}`,
    });

    let sent = 0;
    let skipped = 0;
    let failed = 0;
    const sentAt = new Date(now).toISOString();

    for (const item of subscriptions) {
      const lastActivity = activityByUser.get(item.user_id);
      const hasRecentActivity = lastActivity && new Date(lastActivity).getTime() >= cutoff;
      const hasRecentCompletion = usersWithRecentCompletedQuiz.has(item.user_id);
      const remindedRecently = item.last_quiz_reminder_at
        && new Date(item.last_quiz_reminder_at).getTime() >= cutoff;

      if (hasRecentActivity || hasRecentCompletion || remindedRecently) {
        skipped += 1;
        continue;
      }

      try {
        await webpush.sendNotification(item.subscription, payload);
        await updateQuizReminderSentAt(item.endpoint, sentAt);
        sent += 1;
      } catch (error) {
        if (error.statusCode === 404 || error.statusCode === 410) {
          await deleteSubscription(item.endpoint);
        }
        console.error('Quiz reminder delivery failed:', error.message);
        failed += 1;
      }
    }

    return Response.json({ success: failed === 0, sent, skipped, failed });
  } catch (error) {
    console.error('Quiz reminder job failed:', error);
    return Response.json({ success: false, error: error.message }, { status: 500 });
  }
}
