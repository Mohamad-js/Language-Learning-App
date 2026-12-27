export async function authenticateSupabaseRequest(request, { includeAdmin = true } = {}) {
  const authorization = request.headers.get('authorization') || '';
  const token = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return null;

  const url = process.env.SUPABASE_URL?.replace(/\/$/, '');
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new Error('Supabase server configuration is missing.');
  }

  const headers = {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${token}`,
  };
  const userResponse = await fetch(`${url}/auth/v1/user`, { headers });
  if (!userResponse.ok) {
    const error = new Error('Sign in is required for this request.');
    error.status = 401;
    throw error;
  }
  const user = await userResponse.json();

  let isAdmin = false;
  if (includeAdmin) {
    const adminResponse = await fetch(`${url}/rest/v1/rpc/is_admin`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: '{}',
    });
    if (!adminResponse.ok) {
      throw new Error('Could not verify the account role.');
    }
    isAdmin = (await adminResponse.json()) === true;
  }

  return {
    user,
    isAdmin,
    token,
  };
}
