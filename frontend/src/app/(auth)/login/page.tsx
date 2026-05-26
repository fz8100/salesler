import { getTranslations } from 'next-intl/server';
import Typography from '@/components/Typography';

export default async function LoginPage() {
  const t = await getTranslations('auth.login');

  return (
    <section>
      <header className="mb-6 text-center">
        <Typography variant="h3">{t('title')}</Typography>
        <Typography variant="bodySm" className="mt-1 text-slate-500">
          {t('subtitle')}
        </Typography>
      </header>
      {/* Sprint 3: LoginForm component */}
      <Typography variant="bodySm" className="text-center text-slate-400">
        Login form will be built in Sprint 3.
      </Typography>
    </section>
  );
}
