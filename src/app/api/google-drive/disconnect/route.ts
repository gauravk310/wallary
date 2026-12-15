import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { disconnectUserDrive } from '@/lib/googleDrive';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    await disconnectUserDrive(user.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to disconnect Google Drive.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
