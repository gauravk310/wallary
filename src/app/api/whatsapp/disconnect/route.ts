import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { whatsappManager } from '@/lib/whatsapp/whatsappManager';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  await whatsappManager.disconnect(user.id);
  return NextResponse.json(whatsappManager.getPublicState(user.id));
}
