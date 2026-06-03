import { Suspense } from 'react';
import Typography from '@/components/Typography';
import InviteAcceptContent from './InviteAcceptContent';

export default function InviteAcceptPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-50 to-accent-50/30 p-4">
      <article className="w-full max-w-md rounded-xl border-2 border-slate-200 bg-white p-8 shadow-raised">
        <header className="mb-6 text-center">
          <Typography variant="h2" as="h1">
            Salesler
          </Typography>
        </header>
        <Suspense
          fallback={
            <div className="flex justify-center py-8">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-accent-500 border-t-transparent" />
            </div>
          }
        >
          <InviteAcceptContent />
        </Suspense>
      </article>
    </main>
  );
}
