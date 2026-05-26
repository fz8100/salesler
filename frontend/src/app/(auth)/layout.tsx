import Typography from '@/components/Typography';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <article className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <header className="mb-6 text-center">
          <Typography variant="h2" as="h1">
            Salesler
          </Typography>
        </header>
        {children}
      </article>
    </main>
  );
}
