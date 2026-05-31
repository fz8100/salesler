import { redirect } from 'next/navigation';
import { getServerSession } from '@/lib/serverSession';
import AppShell from './AppShell';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerSession();
  if (!session) redirect('/login');

  return <AppShell user={session.user}>{children}</AppShell>;
}
