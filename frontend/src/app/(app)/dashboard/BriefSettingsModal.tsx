'use client';

import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import Button from '@/components/Button';
import Input from '@/components/Input';
import Typography from '@/components/Typography';
import ResponsiveDialog from '@/components/ResponsiveDialog';
import FormField from '@/components/FormField';
import ToggleSwitch from '@/components/ToggleSwitch';
import { useGetPreferencesQuery, useUpdatePreferencesMutation } from '@/store/api/dashboardApi';
import type { DashboardPreferences } from '@/store/api/dashboardApi';
import { X } from 'lucide-react';

interface Props {
  onClose: () => void;
}

export default function BriefSettingsModal({ onClose }: Props) {
  const t = useTranslations('dashboard.settings');
  const tCommon = useTranslations('common.actions');
  const [prefs, setPrefs] = useState<DashboardPreferences>({ timezone: 'UTC', briefEnabled: true, briefHour: 6 });
  const [saved, setSaved] = useState(false);

  const { data: fetchedPrefs } = useGetPreferencesQuery();
  const [updatePreferences, { isLoading: saving }] = useUpdatePreferencesMutation();

  useEffect(() => {
    if (fetchedPrefs) {
      setPrefs(fetchedPrefs);
    }
  }, [fetchedPrefs]);

  const handleSave = async () => {
    setSaved(false);
    try {
      const updated = await updatePreferences(prefs).unwrap();
      setPrefs(updated);
      setSaved(true);
    } catch {
      // handled
    }
  };

  return (
    <ResponsiveDialog open onClose={onClose} ariaLabel="Brief settings">
      <div className="p-6">
        <div className="flex items-center justify-between">
          <Typography variant="h3">{t('title')}</Typography>
          <button onClick={onClose} aria-label="Close" className="min-h-11 min-w-11 rounded-full p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-600 transition-colors">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-6 space-y-4">
          <Input
            label={t('timezone')}
            value={prefs.timezone}
            onChange={(e) => setPrefs({ ...prefs, timezone: e.target.value })}
            placeholder="America/New_York"
          />

          <FormField label={t('briefHour')}>
            <select
              value={prefs.briefHour}
              onChange={(e) => setPrefs({ ...prefs, briefHour: parseInt(e.target.value) })}
              className="w-full h-12 min-h-[48px] rounded-lg border-2 border-neutral-300 px-3 text-sm focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:border-primary-500 focus-visible:outline-none transition-all duration-200"
            >
              {Array.from({ length: 24 }, (_, i) => (
                <option key={i} value={i}>
                  {i.toString().padStart(2, '0')}:00
                </option>
              ))}
            </select>
          </FormField>

          <ToggleSwitch
            checked={prefs.briefEnabled}
            onChange={(checked) => setPrefs({ ...prefs, briefEnabled: checked })}
            label={t('enabled')}
          />
        </div>

        <div className="mt-6 flex items-center justify-between">
          {saved ? (
            <Typography variant="caption" className="text-green-600">
              {t('saved')}
            </Typography>
          ) : <span />}
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={onClose}>
              {tCommon('cancel')}
            </Button>
            <Button variant="primary" size="sm" onClick={handleSave} loading={saving}>
              {t('save')}
            </Button>
          </div>
        </div>
      </div>
    </ResponsiveDialog>
  );
}
