import { redirect } from 'next/navigation';
import { getServerSession } from '@/lib/serverSession';
import AdminShell from './AdminShell';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerSession();
  if (!session) redirect('/login');
  if (!session.user.isSuperAdmin) redirect('/dashboard');

  return <AdminShell>{children}</AdminShell>;
}
