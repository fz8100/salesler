'use client';

import { useTranslations } from 'next-intl';
import { ChevronUp, ChevronDown } from 'lucide-react';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import ToggleSwitch from '@/components/ToggleSwitch';
import ResponsiveDialog from '@/components/ResponsiveDialog';
import { DialogFooter } from '@/components/ResponsiveDialog';
import type { WidgetConfig } from '@/hooks/useDashboardLayout';

interface DashboardSettingsModalProps {
  open: boolean;
  onClose: () => void;
  widgets: WidgetConfig[];
  toggleWidget: (id: string) => void;
  moveUp: (id: string) => void;
  moveDown: (id: string) => void;
  resetToDefault: () => void;
}

export default function DashboardSettingsModal({
  open,
  onClose,
  widgets,
  toggleWidget,
  moveUp,
  moveDown,
  resetToDefault,
}: DashboardSettingsModalProps) {
  const t = useTranslations('dashboard.widgetSettings');
  const tw = useTranslations('dashboard.widgets');

  const visibleWidgets = widgets.filter((w) => w.visible);
  const hiddenWidgets = widgets.filter((w) => !w.visible);

  return (
    <ResponsiveDialog
      open={open}
      onClose={onClose}
      maxWidth="max-w-[80vw]"
      ariaLabel={t('title')}
      title={t('title')}
    >
      <Typography variant="bodySm" className="text-neutral-500">
        {t('showHide')}
      </Typography>

      {/* Visible widgets — 3 columns */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {visibleWidgets.map((w: WidgetConfig) => (
          <div
            key={w.id}
            className="flex items-center justify-between rounded-xl border border-neutral-200 bg-white px-4 py-3"
          >
            <div className="flex items-center gap-3">
              <div className="flex flex-col gap-0.5">
                <button
                  type="button"
                  onClick={() => moveUp(w.id)}
                  className="text-neutral-400 hover:text-neutral-600 disabled:opacity-30"
                  disabled={visibleWidgets.indexOf(w) === 0}
                  aria-label={`Move ${tw(w.id)} up`}
                >
                  <ChevronUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => moveDown(w.id)}
                  className="text-neutral-400 hover:text-neutral-600 disabled:opacity-30"
                  disabled={visibleWidgets.indexOf(w) === visibleWidgets.length - 1}
                  aria-label={`Move ${tw(w.id)} down`}
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
              </div>
              <Typography variant="bodySm" className="font-medium text-neutral-800">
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
          <Typography variant="caption" className="mt-5 block text-neutral-400">
            {t('hidden')}
          </Typography>
          <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {hiddenWidgets.map((w: WidgetConfig) => (
              <div
                key={w.id}
                className="flex items-center justify-between rounded-xl border border-dashed border-neutral-200 bg-neutral-50 px-4 py-3"
              >
                <Typography variant="bodySm" className="text-neutral-500">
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

      <DialogFooter>
        <div className="flex items-center justify-between">
          <Button variant="ghost" size="sm" onClick={resetToDefault}>
            {t('reset')}
          </Button>
          <Button variant="primary" size="sm" onClick={onClose}>
            {t('done')}
          </Button>
        </div>
      </DialogFooter>
    </ResponsiveDialog>
  );
}
