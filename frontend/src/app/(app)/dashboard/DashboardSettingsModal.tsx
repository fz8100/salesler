'use client';

import { useTranslations } from 'next-intl';
import { ChevronUp, ChevronDown } from 'lucide-react';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import ToggleSwitch from '@/components/ToggleSwitch';
import ResponsiveDialog from '@/components/ResponsiveDialog';
import { useDashboardLayout } from '@/hooks/useDashboardLayout';
import type { WidgetConfig } from '@/hooks/useDashboardLayout';

interface DashboardSettingsModalProps {
  open: boolean;
  onClose: () => void;
}

export default function DashboardSettingsModal({ open, onClose }: DashboardSettingsModalProps) {
  const t = useTranslations('dashboard.widgetSettings');
  const tw = useTranslations('dashboard.widgets');
  const { widgets, toggleWidget, moveUp, moveDown, resetToDefault } = useDashboardLayout();

  const visibleWidgets = widgets.filter((w) => w.visible);
  const hiddenWidgets = widgets.filter((w) => !w.visible);

  return (
    <ResponsiveDialog open={open} onClose={onClose} maxWidth="max-w-lg sm:max-w-xl" ariaLabel={t('title')}>
      <div className="p-6">
        <Typography variant="h2" className="text-lg font-semibold text-slate-900">
          {t('title')}
        </Typography>

        <Typography variant="bodySm" className="mt-1 text-slate-500">
          {t('showHide')}
        </Typography>

        {/* Visible widgets */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {visibleWidgets.map((w: WidgetConfig) => (
            <div
              key={w.id}
              className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2.5"
            >
              <div className="flex items-center gap-2">
                <div className="flex flex-col gap-0.5">
                  <button
                    type="button"
                    onClick={() => moveUp(w.id)}
                    className="text-slate-400 hover:text-slate-600 disabled:opacity-30"
                    disabled={visibleWidgets.indexOf(w) === 0}
                    aria-label={`Move ${tw(w.id)} up`}
                  >
                    <ChevronUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveDown(w.id)}
                    className="text-slate-400 hover:text-slate-600 disabled:opacity-30"
                    disabled={visibleWidgets.indexOf(w) === visibleWidgets.length - 1}
                    aria-label={`Move ${tw(w.id)} down`}
                  >
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>
                </div>
                <Typography variant="bodySm" className="font-medium text-slate-800">
                  {tw(w.id)}
                </Typography>
              </div>
              <ToggleSwitch
                checked={w.visible}
                onChange={() => toggleWidget(w.id)}
                size="sm"
              />
            </div>
          ))}
        </div>

        {/* Hidden widgets */}
        {hiddenWidgets.length > 0 && (
          <>
            <Typography variant="caption" className="mt-4 block text-slate-400">
              {t('hidden')}
            </Typography>
            <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {hiddenWidgets.map((w: WidgetConfig) => (
                <div
                  key={w.id}
                  className="flex items-center justify-between rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3 py-2.5"
                >
                  <Typography variant="bodySm" className="text-slate-500">
                    {tw(w.id)}
                  </Typography>
                  <ToggleSwitch
                    checked={w.visible}
                    onChange={() => toggleWidget(w.id)}
                    size="sm"
                  />
                </div>
              ))}
            </div>
          </>
        )}

        {/* Actions */}
        <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4">
          <Button variant="ghost" size="sm" onClick={resetToDefault}>
            {t('reset')}
          </Button>
          <Button variant="primary" size="sm" onClick={onClose}>
            {t('done')}
          </Button>
        </div>
      </div>
    </ResponsiveDialog>
  );
}
