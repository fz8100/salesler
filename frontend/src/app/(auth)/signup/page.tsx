import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import Typography from '@/components/Typography';
import SignupForm from './SignupForm';

export default async function SignupPage() {
  const t = await getTranslations('auth.signup');

  return (
    <section>
      <header className="mb-6 text-center">
        <Typography variant="h3">{t('title')}</Typography>
        <Typography variant="bodySm" className="mt-1 text-slate-500">
          {t('subtitle')}
        </Typography>
      </header>
      <SignupForm />
      <footer className="mt-6 text-center">
        <Typography variant="bodySm" className="text-slate-500">
          {t('hasAccount')}{' '}
          <Link href="/login" className="font-medium text-accent-600 hover:text-accent-700">
            {t('signIn')}
          </Link>
        </Typography>
      </footer>
    </section>
  );
}
