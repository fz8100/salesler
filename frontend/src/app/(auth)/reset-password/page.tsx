import { Suspense } from 'react';
import Typography from '@/components/Typography';
import ResetPasswordForm from './ResetPasswordForm';

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="text-center">
          <Typography variant="bodySm" className="text-slate-400">
            Loading...
          </Typography>
        </div>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}
