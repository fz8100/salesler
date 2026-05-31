'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import Card from '@/components/Card';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import { apiClient } from '@/lib/apiClient';

interface Reminder {
  reminderId: string;
  dealId: string;
  dealName: string;
  dealValue: number;
  type: 'stale_deal' | 'proposal_no_reply' | 'high_value_stalled';
  title: string;
  description: string;
  status: string;
  createdAt: string;
}

interface Props {
  reminders: Reminder[];
  tier: string;
  onUpdate: () => void;
}

const TYPE_ICONS: Record<string, string> = {
  stale_deal: '⏰',
  proposal_no_reply: '📨',
  high_value_stalled: '💰',
};

export default function ReminderPanel({ reminders, tier, onUpdate }: Props) {
  const t = useTranslations('dashboard.reminders');
  const router = useRouter();
  const [snoozeOpen, setSnoozeOpen] = useState<string | null>(null);

  if (tier === 'free') {
    return (
      <Card variant="ambient" className="p-6">
        <Typography variant="h3">{t('upgradeTitle')}</Typography>
        <Typography variant="bodySm" className="mt-2 text-slate-500">
          {t('upgradeDescription')}
        </Typography>
        <Button variant="primary" size="sm" className="mt-4" onClick={() => window.location.href = '/settings'}>
          {t('upgradeCta')}
        </Button>
      </Card>
    );
  }

  const handleSnooze = async (reminderId: string, duration: '1d' | '3d' | '1w') => {
    try {
      await apiClient.post(`/dashboard/reminders/${reminderId}/snooze`, { duration });
      setSnoozeOpen(null);
      onUpdate();
    } catch {
      // handled
    }
  };

  const handleDismiss = async (reminderId: string) => {
    try {
      await apiClient.post(`/dashboard/reminders/${reminderId}/dismiss`);
      onUpdate();
    } catch {
      // handled
    }
  };

  const getAge = (createdAt: string): string => {
    const days = Math.floor((Date.now() - new Date(createdAt).getTime()) / (1000 * 60 * 60 * 24));
    if (days === 0) return t('ageToday');
    return t('ageDaysAgo', { days });
  };

  return (
    <Card variant="ambient" className="p-6">
      <Typography variant="h3">{t('title')}</Typography>

      {reminders.length === 0 ? (
        <Typography variant="bodySm" className="mt-4 text-slate-400">
          {t('empty')}
        </Typography>
      ) : (
        <div className="mt-4 space-y-3">
          {reminders.map((reminder) => (
            <div
              key={reminder.reminderId}
              className="rounded-lg border border-slate-100 p-3"
            >
              <div className="flex items-start gap-2">
                <span className="text-lg">{TYPE_ICONS[reminder.type] ?? '🔔'}</span>
                <div className="min-w-0 flex-1">
                  <button
                    className="text-left text-sm font-medium text-blue-600 hover:underline"
                    onClick={() => router.push(`/deals/${reminder.dealId}`)}
                  >
                    {reminder.dealName}
                  </button>
                  <Typography variant="caption" className="mt-0.5 text-slate-600">
                    {reminder.description}
                  </Typography>
                  <Typography variant="caption" className="mt-1 text-slate-400">
                    {getAge(reminder.createdAt)}
                  </Typography>
                </div>
              </div>

              <div className="mt-2 flex items-center gap-2">
                <div className="relative">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSnoozeOpen(snoozeOpen === reminder.reminderId ? null : reminder.reminderId)}
                  >
                    {t('snooze')}
                  </Button>
                  {snoozeOpen === reminder.reminderId && (
                    <div className="absolute left-0 top-full z-10 mt-1 rounded-lg border border-slate-200 bg-white p-2 shadow-lg">
                      <button
                        className="block w-full rounded px-3 py-1 text-left text-sm hover:bg-slate-50"
                        onClick={() => handleSnooze(reminder.reminderId, '1d')}
                      >
                        {t('snooze1d')}
                      </button>
                      <button
                        className="block w-full rounded px-3 py-1 text-left text-sm hover:bg-slate-50"
                        onClick={() => handleSnooze(reminder.reminderId, '3d')}
                      >
                        {t('snooze3d')}
                      </button>
                      <button
                        className="block w-full rounded px-3 py-1 text-left text-sm hover:bg-slate-50"
                        onClick={() => handleSnooze(reminder.reminderId, '1w')}
                      >
                        {t('snooze1w')}
                      </button>
                    </div>
                  )}
                </div>
                <Button variant="ghost" size="sm" onClick={() => handleDismiss(reminder.reminderId)}>
                  {t('dismiss')}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
