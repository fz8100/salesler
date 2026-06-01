'use client';

import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import Button from '@/components/Button';
import Input from '@/components/Input';
import Typography from '@/components/Typography';
import ResponsiveDialog from '@/components/ResponsiveDialog';
import { apiClient } from '@/lib/apiClient';

interface Props {
  onClose: () => void;
}

interface Preferences {
  timezone: string;
  briefEnabled: boolean;
  briefHour: number;
}

export default function BriefSettingsModal({ onClose }: Props) {
  const t = useTranslations('dashboard.settings');
  const tCommon = useTranslations('common.actions');
  const [prefs, setPrefs] = useState<Preferences>({ timezone: 'UTC', briefEnabled: true, briefHour: 6 });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    apiClient.get<Preferences>('/dashboard/preferences').then(setPrefs).catch(() => {});
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setSaved(false);
    try {
      const updated = await apiClient.patch<Preferences>('/dashboard/preferences', prefs);
      setPrefs(updated);
      setSaved(true);
    } catch {
      // handled
    } finally {
      setSaving(false);
    }
  };

  return (
    <ResponsiveDialog open onClose={onClose} ariaLabel="Brief settings">
      <div className="p-6">
        <div className="flex items-center justify-between">
          <Typography variant="h3">{t('title')}</Typography>
          <button onClick={onClose} aria-label="Close" className="min-h-11 min-w-11 rounded p-1 text-slate-400 hover:text-slate-600">
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="mt-6 space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">{t('timezone')}</label>
            <Input
              value={prefs.timezone}
              onChange={(e) => setPrefs({ ...prefs, timezone: e.target.value })}
              placeholder="America/New_York"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">{t('briefHour')}</label>
            <select
              value={prefs.briefHour}
              onChange={(e) => setPrefs({ ...prefs, briefHour: parseInt(e.target.value) })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              {Array.from({ length: 24 }, (_, i) => (
                <option key={i} value={i}>
                  {i.toString().padStart(2, '0')}:00
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-3">
            <input
              type="checkbox"
              id="briefEnabled"
              checked={prefs.briefEnabled}
              onChange={(e) => setPrefs({ ...prefs, briefEnabled: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            <label htmlFor="briefEnabled" className="text-sm text-slate-700">
              {t('enabled')}
            </label>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-between">
          {saved && (
            <Typography variant="caption" className="text-green-600">
              {t('saved')}
            </Typography>
          )}
          {!saved && <span />}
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
