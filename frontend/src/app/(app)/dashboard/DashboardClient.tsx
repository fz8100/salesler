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
import PipelineSnapshot from './PipelineSnapshot';
import RecentActivityFeed from './RecentActivityFeed';
import FloatingActions from './FloatingActions';

// ─── Types ───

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

interface DashboardStats {
  totalPipelineValue: number;
  totalPipelineChange: number;
  dealsThisWeek: number;
  proposalsSent7d: number;
  winRate30d: number;
  winRateSampleSize: number;
}

interface ActivityItem {
  id: string;
  eventType: string;
  description: string;
  entityType?: string;
  entityId?: string;
  userName?: string;
  timestamp: string;
}

// ─── Constants ───

const ATTENTION_LIMIT = 5;
const ACTIVITY_LIMIT = 15;

// ─── Helpers ───

function getGreetingKey(hour: number): 'morning' | 'afternoon' | 'evening' {
  if (hour < 12) return 'morning';
  if (hour < 18) return 'afternoon';
  return 'evening';
}

// ─── Component ───

export default function DashboardClient() {
  const t = useTranslations('dashboard');
  const user = getUser();
  const tier = user?.tier ?? 'free';
  const firstName = user?.name?.split(' ')[0] ?? '';
  const hasVoice = tier === 'pro' || tier === 'team';

  // Existing state
  const [brief, setBrief] = useState<BriefData | null>(null);
  const [attention, setAttention] = useState<AttentionCard[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [loading, setLoading] = useState(true);

  // New state
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState(false);
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [activityLoading, setActivityLoading] = useState(true);
  const [activityError, setActivityError] = useState(false);

  // ─── Data loaders ───

  const loadCore = useCallback(async () => {
    setLoading(true);
    try {
      const results = await Promise.allSettled([
        tier === 'pro' || tier === 'team'
          ? apiClient.get<BriefData>('/dashboard/brief')
          : Promise.resolve(null),
        apiClient.get<AttentionCard[]>(`/dashboard/attention?limit=${ATTENTION_LIMIT}`),
        tier !== 'free'
          ? apiClient.get<Reminder[]>('/dashboard/reminders')
          : Promise.resolve([]),
      ]);

      if (results[0]?.status === 'fulfilled') setBrief(results[0].value as BriefData | null);
      if (results[1]?.status === 'fulfilled') setAttention((results[1].value as AttentionCard[]) ?? []);
      if (results[2]?.status === 'fulfilled') setReminders((results[2].value as Reminder[]) ?? []);
    } finally {
      setLoading(false);
    }
  }, [tier]);

  const loadStats = useCallback(async () => {
    setStatsLoading(true);
    setStatsError(false);
    try {
      const data = await apiClient.get<DashboardStats>('/dashboard/stats');
      setStats(data);
    } catch {
      setStatsError(true);
    } finally {
      setStatsLoading(false);
    }
  }, []);

  const loadActivity = useCallback(async () => {
    setActivityLoading(true);
    setActivityError(false);
    try {
      const data = await apiClient.get<ActivityItem[]>(`/dashboard/activity?limit=${ACTIVITY_LIMIT}`);
      setActivities(data);
    } catch {
      setActivityError(true);
    } finally {
      setActivityLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCore();
    loadStats();
    loadActivity();
  }, [loadCore, loadStats, loadActivity]);

  // ─── Realtime ───

  useRealtime(['brief.ready', 'reminder.created', 'workspace:events'], (msg) => {
    if (msg.type === 'brief.ready' || msg.type === 'reminder.created') {
      loadCore();
    }
    if (msg.type === 'workspace:events') {
      // Prepend new event to activity feed
      const event = msg as unknown as ActivityItem;
      if (event.id && event.eventType) {
        setActivities((prev) => [event, ...prev].slice(0, ACTIVITY_LIMIT));
      } else {
        loadActivity();
      }
    }
  });

  // ─── Greeting ───

  const now = new Date();
  const greetingKey = getGreetingKey(now.getHours());
  const dateStr = now.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  // ─── Render ───

  if (loading) {
    return (
      <section className="p-6">
        <Typography variant="h1">
          {t(`greeting.${greetingKey}`, { name: firstName })}
        </Typography>
        <Typography variant="bodySm" className="mt-1 text-slate-500">
          {t('greeting.date', { date: dateStr })}
        </Typography>
        <div className="mt-6 animate-pulse space-y-4">
          <div className="h-24 rounded-card bg-slate-100" />
          <div className="h-48 rounded-card bg-slate-100" />
          <div className="h-64 rounded-card bg-slate-100" />
        </div>
      </section>
    );
  }

  return (
    <section className="p-6 pb-24">
      {/* Greeting */}
      <Typography variant="h1">
        {t(`greeting.${greetingKey}`, { name: firstName })}
      </Typography>
      <Typography variant="bodySm" className="mt-1 text-slate-500">
        {t('greeting.date', { date: dateStr })}
      </Typography>

      {/* Pipeline Snapshot */}
      <div className="mt-6">
        <PipelineSnapshot
          stats={stats}
          loading={statsLoading}
          error={statsError}
          onRetry={loadStats}
        />
      </div>

      {/* Main grid */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left column: Brief + Attention + Activity */}
        <div className="space-y-6 lg:col-span-2">
          <DailyBriefCard brief={brief} tier={tier} onRegenerate={loadCore} />
          <NeedsAttentionList cards={attention} tier={tier} onUpdate={loadCore} />
          <RecentActivityFeed
            activities={activities}
            loading={activityLoading}
            error={activityError}
            onRetry={loadActivity}
          />
        </div>

        {/* Right column: Schedule + Reminders */}
        <div className="space-y-6">
          <TodaySchedule />
          <ReminderPanel reminders={reminders} tier={tier} onUpdate={loadCore} />
        </div>
      </div>

      {/* Floating Quick Actions */}
      <FloatingActions showVoice={hasVoice} />
    </section>
  );
}
