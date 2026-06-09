import { redirect } from 'next/navigation';
import { getServerSessionWithValidation } from '@/lib/serverSession';
import AdminShell from './AdminShell';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerSessionWithValidation();
  if (!session) redirect('/login');
  // isSuperAdmin check is handled client-side by AdminShell to avoid
  // calling /auth/refresh server-side (which would rotate the token and
  // invalidate the browser's cookie).
  return <AdminShell>{children}</AdminShell>;
}
