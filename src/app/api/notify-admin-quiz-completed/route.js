import webpush from 'web-push';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { authenticateSupabaseRequest } from '@/lib/supabaseRequestAuth';
import { deleteSubscription, getAdminSubscriptions } from '@/lib/pushSubscriptionStore';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function configureWebPush() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) throw new Error('VAPID keys are not configured.');

  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || 'mailto:mohamadgomar1997@gmail.com',
    publicKey,
    privateKey
  );
}

export async function POST(request) {
  try {
    const auth = await authenticateSupabaseRequest(request);
    if (!auth) {
      return Response.json({ success: false, error: 'Sign in to report quiz completion.' }, { status: 401 });
    }

    const { quizNumber, quizTitle, score, grade, takenAt } = await request.json();
    const completedAt = new Date(takenAt);
    if (!quizNumber || !takenAt || !Number.isFinite(completedAt.getTime()) || !Number.isFinite(Number(score))) {
      return Response.json({ success: false, error: 'Quiz completion details are incomplete.' }, { status: 400 });
    }

    const client = createSupabaseServerClient();
    const resultParams = new URLSearchParams({
      select: 'quiz_number',
      user_id: `eq.${auth.user.id}`,
      quiz_number: `eq.${String(quizNumber)}`,
      taken_at: `eq.${completedAt.toISOString()}`,
      limit: '1',
    });
    const { data: savedResult } = await client.request(`/quiz_results?${resultParams}`);
    if (!Array.isArray(savedResult) || savedResult.length === 0) {
      return Response.json({ success: false, error: 'The completed quiz result has not synced yet.' }, { status: 409 });
    }

    const adminSubscriptions = await getAdminSubscriptions();
    if (adminSubscriptions.length === 0) {
      return Response.json({ success: true, sent: 0, message: 'No admin device is subscribed.' });
    }

    configureWebPush();
    const params = new URLSearchParams({
      select: 'full_name,username,email',
      id: `eq.${auth.user.id}`,
      limit: '1',
    });
    const { data: profiles } = await client.request(`/profiles?${params}`);
    const profile = profiles?.[0];
    const person = profile?.full_name || (profile?.username ? `@${profile.username}` : profile?.email) || 'A user';
    const title = 'Quiz completed';
    const body = `${person} completed Quiz ${quizNumber}${quizTitle ? `: ${quizTitle}` : ''}. Score: ${Number(score)}/20${grade ? ` (${grade})` : ''}.`;
    const payload = JSON.stringify({
      title,
      body,
      icon: '/logo-192.png',
      url: '/progress',
      tag: `quiz-completed-${quizNumber}-${completedAt.getTime()}`,
    });

    const results = await Promise.all(adminSubscriptions.map(async ({ endpoint, subscription }) => {
      try {
        await webpush.sendNotification(subscription, payload);
        return { success: true };
      } catch (error) {
        if (error.statusCode === 404 || error.statusCode === 410) {
          await deleteSubscription(endpoint);
        }
        console.error('Admin quiz notification failed:', error.message);
        return { success: false };
      }
    }));

    return Response.json({
      success: results.some((result) => result.success),
      sent: results.filter((result) => result.success).length,
      total: results.length,
    });
  } catch (error) {
    console.error('Admin quiz notification failed:', error);
    return Response.json({ success: false, error: error.message }, { status: error.status || 500 });
  }
}
