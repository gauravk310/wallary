import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { getUserDriveStatus } from '@/lib/googleDrive';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const status = await getUserDriveStatus(user.id);
    return NextResponse.json(status);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to check Google Drive status.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
