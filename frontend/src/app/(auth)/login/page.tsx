import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import Typography from '@/components/Typography';
import LoginForm from './LoginForm';
import AuthRedirectGuard from './AuthRedirectGuard';

export default async function LoginPage() {
  const t = await getTranslations('auth.login');

  return (
    <section>
      <AuthRedirectGuard />
      <header className="mb-6 text-center">
        <Typography variant="h3">{t('title')}</Typography>
        <Typography variant="bodySm" className="mt-1 text-slate-500">
          {t('subtitle')}
        </Typography>
      </header>
      <LoginForm />
      <footer className="mt-6 text-center">
        <Typography variant="bodySm" className="text-slate-500">
          {t('noAccount')}{' '}
          <Link href="/signup" className="font-medium text-accent-600 hover:text-accent-700">
            {t('signUp')}
          </Link>
        </Typography>
      </footer>
    </section>
  );
}
