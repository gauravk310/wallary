import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import HomeDashboard from '@/components/HomeDashboard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const user = await getSessionUser();
  if (!user) {
    redirect('/login');
  }

  return <HomeDashboard user={user} />;
}
