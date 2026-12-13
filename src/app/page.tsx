import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { whatsappManager } from '@/lib/whatsapp/whatsappManager';
import HomeDashboard from '@/components/HomeDashboard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const user = await getSessionUser();
  if (!user) {
    redirect('/login');
  }

  const initialState = whatsappManager.getPublicState(user.id);
  return <HomeDashboard user={user} initialState={initialState} />;
}
