'use client';

import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';

import { useRealtime } from '@/hooks/useRealtime';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import {
  dashboardApi,
  useGetBriefQuery,
  useGetAttentionQuery,
  useGetRemindersQuery,
  useGetStatsQuery,
  useGetActivityQuery,
} from '@/store/api/dashboardApi';
import type { ActivityItem } from '@/store/api/dashboardApi';
import Typography from '@/components/Typography';
import DailyBriefCard from './DailyBriefCard';
import NeedsAttentionList from './NeedsAttentionList';
import ReminderPanel from './ReminderPanel';
import TodaySchedule from './TodaySchedule';
import PipelineSnapshot from './PipelineSnapshot';
import RecentActivityFeed from './RecentActivityFeed';
import FloatingActions from './FloatingActions';

const ACTIVITY_LIMIT = 15;
const EMPTY_ACTIVITIES: ActivityItem[] = [];

function getGreetingKey(hour: number): 'morning' | 'afternoon' | 'evening' {
  if (hour < 12) return 'morning';
  if (hour < 18) return 'afternoon';
  return 'evening';
}

export default function DashboardClient() {
  const t = useTranslations('dashboard');
  const user = useAppSelector((s) => s.auth.user);
  const tier = user?.tier ?? 'free';
  const firstName = user?.name?.split(' ')[0] ?? '';
  const hasVoice = tier === 'pro' || tier === 'team';
  const dispatch = useAppDispatch();

  const { data: brief, isLoading: briefLoading, isError: briefError } = useGetBriefQuery(undefined, {
    skip: tier !== 'pro' && tier !== 'team',
  });
  const { data: attention = [], isLoading: attentionLoading, isError: attentionError } = useGetAttentionQuery({ limit: 5 });
  const { data: reminders = [], isLoading: remindersLoading, isError: remindersError } = useGetRemindersQuery(undefined, {
    skip: tier === 'free',
  });
  const {
    data: stats,
    isLoading: statsLoading,
    isError: statsError,
    refetch: refetchStats,
  } = useGetStatsQuery();
  const {
    data: activityData = EMPTY_ACTIVITIES,
    isLoading: activityLoading,
    isError: activityError,
    refetch: refetchActivity,
  } = useGetActivityQuery({ limit: ACTIVITY_LIMIT });

  // Local state for live-prepended realtime activity items
  const [liveActivities, setLiveActivities] = useState<ActivityItem[]>([]);

  // Merge live prepended items with RTK data, keeping unique ids and total within limit
  const activities: ActivityItem[] = (() => {
    const seen = new Set<string>();
    const merged: ActivityItem[] = [];
    for (const item of [...liveActivities, ...activityData]) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        merged.push(item);
      }
      if (merged.length >= ACTIVITY_LIMIT) break;
    }
    return merged;
  })();

  // Reset live activities when RTK data refreshes
  useEffect(() => {
    setLiveActivities([]);
  }, [activityData]);

  useRealtime(['brief.ready', 'reminder.created', 'workspace:events'], (msg) => {
    if (msg.type === 'brief.ready' || msg.type === 'reminder.created') {
      dispatch(dashboardApi.util.invalidateTags(['Brief', 'Reminders', 'Attention', 'Activity']));
    }
    if (msg.type === 'workspace:events') {
      const event = msg as unknown as ActivityItem;
      if (event.id && event.eventType) {
        setLiveActivities((prev) => [event, ...prev].slice(0, ACTIVITY_LIMIT));
      } else {
        dispatch(dashboardApi.util.invalidateTags(['Activity']));
      }
    }
  });

  // M-6: Treat errors as "settled" so the dashboard still renders.
  // Each section will show its own error UI rather than blocking the whole page.
  const loading =
    (briefLoading && !briefError) ||
    (attentionLoading && !attentionError) ||
    (remindersLoading && !remindersError);

  const now = new Date();
  const greetingKey = getGreetingKey(now.getHours());
  const dateStr = now.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  if (loading) {
    return (
      <section className="p-6">
        <Typography variant="h1">
          {t(`greeting.${greetingKey}`, { name: firstName })}
        </Typography>
        <Typography variant="bodySm" className="mt-1 text-slate-500">
          {t('greeting.date', { date: dateStr })}
        </Typography>
        <div className="mt-6 space-y-4">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-28 animate-shimmer rounded-xl" />
            ))}
          </div>
          <div className="h-48 animate-shimmer rounded-xl" />
          <div className="h-64 animate-shimmer rounded-xl" />
        </div>
      </section>
    );
  }

  return (
    <section className="p-6 pb-24">
      <Typography variant="h1">
        {t(`greeting.${greetingKey}`, { name: firstName })}
      </Typography>
      <Typography variant="bodySm" className="mt-1 text-slate-500">
        {t('greeting.date', { date: dateStr })}
      </Typography>

      <div className="mt-6">
        <PipelineSnapshot
          stats={stats ?? null}
          loading={statsLoading}
          error={statsError}
          onRetry={refetchStats}
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <DailyBriefCard
            brief={brief ?? null}
            tier={tier}
            onRegenerate={() => dispatch(dashboardApi.util.invalidateTags(['Brief']))}
          />
          <NeedsAttentionList
            cards={attention}
            onUpdate={() => dispatch(dashboardApi.util.invalidateTags(['Attention']))}
          />
          <RecentActivityFeed
            activities={activities}
            loading={activityLoading}
            error={activityError}
            onRetry={refetchActivity}
          />
        </div>

        <div className="space-y-6">
          <TodaySchedule />
          <ReminderPanel
            reminders={reminders}
            tier={tier}
            onUpdate={() => dispatch(dashboardApi.util.invalidateTags(['Reminders']))}
          />
        </div>
      </div>

      <FloatingActions showVoice={hasVoice} />
    </section>
  );
}
