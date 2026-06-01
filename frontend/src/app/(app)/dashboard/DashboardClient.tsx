'use client';

import { useState, useEffect, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { apiClient } from '@/lib/apiClient';
import { getUser } from '@/lib/authClient';
import { useRealtime } from '@/hooks/useRealtime';
import Typography from '@/components/Typography';
import DailyBriefCard from './DailyBriefCard';
import NeedsAttentionList from './NeedsAttentionList';
import ReminderPanel from './ReminderPanel';
import TodaySchedule from './TodaySchedule';

interface BriefData {
  narrative: string;
  priorityDeals: { dealId: string; name: string; reason: string }[];
  wins: { dealId: string; name: string; value: number }[];
  totalOpenDeals: number;
  totalOpenValue: number;
  regenerateCount: number;
  generatedAt: string;
}

interface AttentionCard {
  dealId: string;
  dealName: string;
  value: number;
  stage: string;
  stageName: string;
  score: number;
  factors: string[];
  aiReason?: string;
}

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

export default function DashboardClient() {
  const t = useTranslations('dashboard');
  const user = getUser();
  const tier = user?.tier ?? 'free';

  const [brief, setBrief] = useState<BriefData | null>(null);
  const [attention, setAttention] = useState<AttentionCard[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const results = await Promise.allSettled([
        tier === 'pro' || tier === 'team'
          ? apiClient.get<BriefData>('/dashboard/brief')
          : Promise.resolve(null),
        apiClient.get<AttentionCard[]>('/dashboard/attention?limit=5'),
        tier !== 'free'
          ? apiClient.get<Reminder[]>('/dashboard/reminders')
          : Promise.resolve([]),
      ]);

      if (results[0]?.status === 'fulfilled') setBrief(results[0].value as BriefData | null);
      if (results[1]?.status === 'fulfilled') setAttention((results[1].value as AttentionCard[]) ?? []);
      if (results[2]?.status === 'fulfilled') setReminders((results[2].value as Reminder[]) ?? []);
    } catch {
      // Individual failures handled by settled
    } finally {
      setLoading(false);
    }
  }, [tier]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useRealtime(['brief.ready', 'reminder.created'], (msg) => {
    if (msg.type === 'brief.ready') {
      loadData();
    } else if (msg.type === 'reminder.created') {
      loadData();
    }
  });

  if (loading) {
    return (
      <section className="p-6">
        <Typography variant="h1">{t('title')}</Typography>
        <div className="mt-6 animate-pulse space-y-4">
          <div className="h-48 rounded-card bg-slate-100" />
          <div className="h-64 rounded-card bg-slate-100" />
        </div>
      </section>
    );
  }

  return (
    <section className="p-6">
      <Typography variant="h1">{t('title')}</Typography>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left column: Brief + Attention */}
        <div className="space-y-6 lg:col-span-2">
          <DailyBriefCard brief={brief} tier={tier} onRegenerate={loadData} />
          <NeedsAttentionList cards={attention} tier={tier} onUpdate={loadData} />
        </div>

        {/* Right column: Schedule + Reminders */}
        <div className="space-y-6">
          <TodaySchedule />
          <ReminderPanel reminders={reminders} tier={tier} onUpdate={loadData} />
        </div>
      </div>
    </section>
  );
}
