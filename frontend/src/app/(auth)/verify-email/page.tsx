import { Suspense } from 'react';
import Typography from '@/components/Typography';
import VerifyEmailContent from './VerifyEmailContent';

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-primary-500 border-t-transparent" />
          <Typography variant="bodySm" className="mt-4 text-neutral-400">
            Loading...
          </Typography>
        </div>
      }
    >
      <VerifyEmailContent />
    </Suspense>
  );
}
