import { getTranslations } from 'next-intl/server';
import Typography from '@/components/Typography';

export default async function AdminPage() {
  const t = await getTranslations('common.nav');

  return (
    <section className="p-6">
      <Typography variant="h1">{t('admin')}</Typography>
      <Typography variant="bodySm" className="mt-2 text-slate-400">
        Superadmin portal will be built in Sprint 26.
      </Typography>
    </section>
  );
}
