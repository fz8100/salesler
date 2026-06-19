'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import Card, { CardHeader, CardTitle, CardContent } from '@/components/Card';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Badge from '@/components/Badge';
import EmptyState from '@/components/EmptyState';
import UpgradeModal from '@/components/UpgradeModal';
import { useSnoozeReminderMutation, useDismissReminderMutation } from '@/store/api/dashboardApi';
import { Clock, FileText, DollarSign, BellRing, CalendarCheck, UserRoundSearch } from 'lucide-react';

interface Reminder {
  reminderId: string;
  dealId: string;
  dealName: string;
  dealValue: number;
  type: 'stale_deal' | 'proposal_no_reply' | 'high_value_stalled' | 'meeting_followup' | 're_engagement';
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

const TYPE_CONFIG: Record<string, { icon: React.ReactNode; color: string }> = {
  stale_deal: { icon: <Clock className="h-4 w-4" />, color: 'border-l-amber-400' },
  proposal_no_reply: { icon: <FileText className="h-4 w-4" />, color: 'border-l-blue-400' },
  high_value_stalled: { icon: <DollarSign className="h-4 w-4" />, color: 'border-l-rose-400' },
  meeting_followup: { icon: <CalendarCheck className="h-4 w-4" />, color: 'border-l-violet-400' },
  re_engagement: { icon: <UserRoundSearch className="h-4 w-4" />, color: 'border-l-teal-400' },
};

const SNOOZE_DURATION_DAYS: Record<'1d' | '3d' | '1w', number> = {
  '1d': 1,
  '3d': 3,
  '1w': 7,
};

export default function ReminderPanel({ reminders, tier, onUpdate }: Props) {
  const t = useTranslations('dashboard.reminders');
  const router = useRouter();
  const [snoozeOpen, setSnoozeOpen] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [snoozeReminder] = useSnoozeReminderMutation();
  const [dismissReminder] = useDismissReminderMutation();

  const [showUpgrade, setShowUpgrade] = useState(false);

  if (tier === 'free') {
    return (
      <>
        <Card padding="none" className="p-5">
          <CardHeader><CardTitle>{t('upgradeTitle')}</CardTitle></CardHeader>
          <CardContent>
            <Typography variant="bodySm" className="text-slate-500">
              {t('upgradeDescription')}
            </Typography>
            <div className="mt-4 flex gap-2">
              <Button variant="primary" size="sm" onClick={() => setShowUpgrade(true)}>
                {t('upgradeCta')}
              </Button>
            </div>
          </CardContent>
        </Card>
        <UpgradeModal
          open={showUpgrade}
          onClose={() => setShowUpgrade(false)}
          feature="smart_reminders"
          currentTier="free"
        />
      </>
    );
  }

  const handleSnooze = async (reminderId: string, duration: '1d' | '3d' | '1w') => {
    setError('');
    try {
      await snoozeReminder({ reminderId, duration: SNOOZE_DURATION_DAYS[duration] }).unwrap();
      setSnoozeOpen(null);
      onUpdate();
    } catch {
      // M-7: Show error message instead of silently swallowing
      setError(t('snoozeError'));
    }
  };

  const handleDismiss = async (reminderId: string) => {
    setError('');
    try {
      await dismissReminder({ reminderId }).unwrap();
      onUpdate();
    } catch {
      // M-7: Show error message instead of silently swallowing
      setError(t('dismissError'));
    }
  };

  const getAge = (createdAt: string): string => {
    const days = Math.floor((Date.now() - new Date(createdAt).getTime()) / (1000 * 60 * 60 * 24));
    if (days === 0) return t('ageToday');
    return t('ageDaysAgo', { days });
  };

  return (
    <Card padding="none" className="p-5">
      <CardHeader><CardTitle>{t('title')}</CardTitle></CardHeader>
      <CardContent>
        {error && (
          <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2">
            <Typography variant="bodyXs" className="text-red-600">{error}</Typography>
          </div>
        )}
        {reminders.length === 0 ? (
          <EmptyState icon={<BellRing className="h-6 w-6" />} title={t('empty')} />
        ) : (
          <div className="space-y-3">
            {reminders.map((reminder) => {
              const config = TYPE_CONFIG[reminder.type] ?? TYPE_CONFIG.stale_deal;
              return (
                <div
                  key={reminder.reminderId}
                  className={`rounded-xl border border-slate-100 border-l-4 p-3 ${config.color} hover:bg-slate-50 transition-colors duration-200`}
                >
                  <div className="flex items-start gap-2">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg icon-bg-amber">
                      {config.icon}
                    </span>
                    <div className="min-w-0 flex-1">
                      <button
                        className="text-left text-sm font-medium text-accent-600 hover:text-accent-700 transition-colors"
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
                    <Badge variant="default" size="sm">{reminder.type.replace(/_/g, ' ')}</Badge>
                  </div>

                  <div className="mt-2 flex items-center gap-2 pl-9">
                    <div className="relative">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setSnoozeOpen(snoozeOpen === reminder.reminderId ? null : reminder.reminderId)}
                      >
                        {t('snooze')}
                      </Button>
                      {snoozeOpen === reminder.reminderId && (
                        <div className="absolute left-0 top-full z-10 mt-1 min-w-[180px] rounded-xl border-2 border-slate-200 bg-white p-2 shadow-lg animate-scale-in">
                          {(['1d', '3d', '1w'] as const).map((d) => (
                            <button
                              key={d}
                              className="block w-full rounded-lg px-3 py-1.5 text-left text-sm hover:bg-slate-50 transition-colors"
                              onClick={() => handleSnooze(reminder.reminderId, d)}
                            >
                              {t(`snooze${d}`)}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <Button variant="ghost" size="sm" onClick={() => handleDismiss(reminder.reminderId)}>
                      {t('dismiss')}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
