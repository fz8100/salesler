import { getTranslations } from 'next-intl/server';
import Typography from '@/components/Typography';

export default async function DashboardPage() {
  const t = await getTranslations('common.nav');

  return (
    <section className="p-6">
      <Typography variant="h1">{t('dashboard')}</Typography>
      <Typography variant="bodySm" className="mt-2 text-slate-400">
        Dashboard will be built in Sprint 23.
      </Typography>
    </section>
  );
}
