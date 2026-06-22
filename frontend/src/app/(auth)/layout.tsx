import Typography from '@/components/Typography';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-neutral-50 to-primary-50/30 p-4">
      <article className="w-full max-w-md rounded-xl border border-neutral-200 bg-white p-8 shadow-card animate-fade-in-up">
        <header className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-primary-500 to-primary-600 text-lg font-bold text-white">
            S
          </div>
          <Typography variant="h2" as="h1" className="text-gradient-primary">
            Salesler
          </Typography>
        </header>
        {children}
      </article>
    </main>
  );
}
