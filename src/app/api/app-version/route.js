import versionData from '@/app/lib/version.json';

export const dynamic = 'force-dynamic';

export async function GET() {
  return Response.json({ version: versionData.version }, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
