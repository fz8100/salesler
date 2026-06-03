import { redirect } from 'next/navigation';
import { getServerSessionWithValidation } from '@/lib/serverSession';
import AdminShell from './AdminShell';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerSessionWithValidation();
  if (!session) redirect('/login');
  if (!session.user.isSuperAdmin) redirect('/dashboard');
  return <AdminShell>{children}</AdminShell>;
}
