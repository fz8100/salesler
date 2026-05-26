import Typography from '@/components/Typography';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  // Sprint 3 (Auth) will add session verification:
  // const session = await getServerSession();
  // if (!session) redirect('/login');

  return (
    <div className="flex h-screen">
      {/* Desktop sidebar — Sprint 2.5 will flesh this out */}
      <nav className="hidden w-60 flex-col border-r border-slate-200 bg-white md:flex" aria-label="Main">
        <header className="flex h-14 items-center border-b border-slate-200 px-4">
          <Typography variant="h4">Salesler</Typography>
        </header>
        <div className="flex-1 overflow-y-auto p-2">
          <Typography variant="bodySm" className="p-2 text-slate-400">
            Navigation — Sprint 2.5
          </Typography>
        </div>
      </nav>

      <div className="flex flex-1 flex-col overflow-hidden">
        {/* Top bar */}
        <header className="flex h-14 items-center border-b border-slate-200 bg-white px-4">
          <Typography variant="bodySm" className="text-slate-400">
            Top bar — Sprint 2.5
          </Typography>
        </header>

        {/* Main content */}
        <main className="flex-1 overflow-y-auto">{children}</main>
      </div>

      {/* Mobile bottom tab bar — Sprint 2.5 will flesh this out */}
      <nav
        className="fixed inset-x-0 bottom-0 flex border-t border-slate-200 bg-white md:hidden"
        aria-label="Mobile navigation"
      >
        <Typography variant="bodyXs" className="w-full p-3 text-center text-slate-400">
          Bottom tabs — Sprint 2.5
        </Typography>
      </nav>
    </div>
  );
}
