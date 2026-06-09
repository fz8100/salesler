'use client';

import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';

import { useRealtime } from '@/hooks/useRealtime';
import { useSetPageHeader } from '@/contexts/PageHeaderContext';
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
import DailyBriefCard from './DailyBriefCard';
import NeedsAttentionList from './NeedsAttentionList';
import ReminderPanel from './ReminderPanel';
import TodaySchedule from './TodaySchedule';
import PipelineSnapshot from './PipelineSnapshot';
import RecentActivityFeed from './RecentActivityFeed';
import QuickActions from './FloatingActions';
import RevenueChart from './RevenueChart';
import PipelineFunnel from './PipelineFunnel';
import WinRateChart from './WinRateChart';
import ProposalDonut from './ProposalDonut';
import WelcomeBanner from './WelcomeBanner';
import GreetingBanner from './GreetingBanner';

const ACTIVITY_LIMIT = 15;
const EMPTY_ACTIVITIES: ActivityItem[] = [];

function getGreetingKey(hour: number): 'morning' | 'afternoon' | 'evening' {
  if (hour < 12) return 'morning';
  if (hour < 18) return 'afternoon';
  return 'evening';
}

function formatCompactCurrency(cents: number): string {
  const dollars = cents / 100;
  if (dollars >= 1_000_000) return `$${(dollars / 1_000_000).toFixed(1)}M`;
  if (dollars >= 1_000) return `$${(dollars / 1_000).toFixed(1)}k`;
  return `$${dollars.toFixed(0)}`;
}

export default function DashboardClient() {
  const t = useTranslations('dashboard');
  const tNav = useTranslations('common.nav');
  useSetPageHeader({ title: tNav('dashboard') });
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
        <GreetingBanner
          greeting={t(`greeting.${greetingKey}`, { name: firstName })}
          dateStr={dateStr}
          timeOfDay={greetingKey}
        />
        <div className="mt-6 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-36 animate-shimmer rounded-xl" />
            ))}
          </div>
          <div className="h-48 animate-shimmer rounded-xl" />
          <div className="h-64 animate-shimmer rounded-xl" />
        </div>
      </section>
    );
  }

  return (
    <section className="p-6">
      {/* Achievement / Welcome Banner (new users only) */}
      <WelcomeBanner />

      {/* Greeting Banner + Quick Actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <GreetingBanner
          greeting={t(`greeting.${greetingKey}`, { name: firstName })}
          dateStr={dateStr}
          timeOfDay={greetingKey}
          summary={
            stats
              ? `You have ${stats.openDealsCount} active deal${stats.openDealsCount !== 1 ? 's' : ''} worth ${formatCompactCurrency(stats.totalPipelineValue)} in your pipeline`
              : undefined
          }
        />
        <div className="shrink-0">
          <QuickActions showVoice={hasVoice} />
        </div>
      </div>

      {/* ── Row 1: Stat Cards ── */}
      <div className="mt-6">
        <PipelineSnapshot
          stats={stats ?? null}
          loading={statsLoading}
          error={statsError}
          onRetry={refetchStats}
        />
      </div>

      {/* ── Row 2: Daily Brief (full width) ── */}
      <div className="mt-6">
        <DailyBriefCard
          brief={brief ?? null}
          tier={tier}
          onRegenerate={() => dispatch(dashboardApi.util.invalidateTags(['Brief']))}
        />
      </div>

      {/* ── Row 3: Revenue Chart (2/3) + Right Column (1/3) ── */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left: Revenue chart */}
        <div className="lg:col-span-2">
          {stats && <RevenueChart data={stats.revenueTrend} />}
        </div>

        {/* Right: Stacked small widgets — like Sneat sidebar cards */}
        <div className="space-y-4 stagger-children">
          {stats && <WinRateChart data={stats.winRateTrend} currentRate={stats.winRate30d} />}
          {stats && <ProposalDonut data={stats.proposalBreakdown} />}
          {stats && <PipelineFunnel data={stats.pipelineFunnel} />}
        </div>
      </div>

      {/* ── Row 4: Main content (2/3) + Schedule/Reminders (1/3) ── */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <NeedsAttentionList
            cards={attention}
            onUpdate={() => dispatch(dashboardApi.util.invalidateTags(['Attention']))}
          />
          <RecentActivityFeed
            activities={activities}
            loading={activityLoading}
            error={activityError}
            onRetry={refetchActivity}
            liveIds={new Set(liveActivities.map((a) => a.id))}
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

    </section>
  );
}
