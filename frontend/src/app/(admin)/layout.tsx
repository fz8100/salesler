import { redirect } from 'next/navigation';
import { getServerSession } from '@/lib/serverSession';
import Typography from '@/components/Typography';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerSession();
  if (!session) redirect('/login');
  if (!session.user.isSuperAdmin) redirect('/dashboard');

  return (
    <div className="flex h-screen">
      {/* Admin sidebar */}
      <nav className="hidden w-60 flex-col border-r border-slate-200 bg-slate-900 md:flex" aria-label="Admin">
        <header className="flex h-14 items-center border-b border-slate-800 px-4">
          <Typography variant="h4" className="text-white">
            Admin
          </Typography>
        </header>
        <div className="flex-1 overflow-y-auto p-2">
          <Typography variant="bodySm" className="p-2 text-slate-400">
            Admin nav — Sprint 26
          </Typography>
        </div>
      </nav>

      <div className="flex flex-1 flex-col overflow-hidden">
        <main className="flex-1 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}
