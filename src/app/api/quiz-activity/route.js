import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { authenticateSupabaseRequest } from '@/lib/supabaseRequestAuth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    const auth = await authenticateSupabaseRequest(request, { includeAdmin: false });
    if (!auth) {
      return Response.json({ success: false, error: 'Sign in to sync quiz activity.' }, { status: 401 });
    }

    const client = createSupabaseServerClient();
    const params = new URLSearchParams({ on_conflict: 'user_id' });
    await client.request(`/quiz_activity?${params}`, {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({
        user_id: auth.user.id,
        last_activity_at: new Date().toISOString(),
      }),
    });

    return Response.json({ success: true });
  } catch (error) {
    console.error('Could not sync quiz activity:', error);
    return Response.json({ success: false, error: error.message }, { status: error.status || 500 });
  }
}
