import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { listUserFiles } from '@/lib/files';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const files = await listUserFiles(user.id);
    return NextResponse.json({ files });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load files.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
