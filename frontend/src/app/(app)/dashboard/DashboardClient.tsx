'use client';

import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { Settings } from 'lucide-react';

import { useRealtime } from '@/hooks/useRealtime';
import { useDashboardLayout } from '@/hooks/useDashboardLayout';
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
import RecentWins from './RecentWins';
import ActivityHeatmap from './ActivityHeatmap';
import WelcomeBanner from './WelcomeBanner';
import GreetingBanner from './GreetingBanner';
import DashboardSettingsModal from './DashboardSettingsModal';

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
  const hasVoice = tier === 'solo' || tier === 'team';
  const dispatch = useAppDispatch();

  const { data: brief, isLoading: briefLoading, isError: briefError } = useGetBriefQuery(undefined, {
    skip: tier !== 'solo' && tier !== 'team',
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

  const { widgets } = useDashboardLayout();
  const [settingsOpen, setSettingsOpen] = useState(false);

  // M-6: Treat errors as "settled" so the dashboard still renders.
  // Each section will show its own error UI rather than blocking the whole page.
  const loading =
    (briefLoading && !briefError) ||
    (attentionLoading && !attentionError) ||
    (remindersLoading && !remindersError);

  const widgetOf = (id: string) =>
    widgets.find((w) => w.id === id) ?? { id, label: '', visible: true, order: 0 };

  const now = new Date();
  const greetingKey = getGreetingKey(now.getHours());
  const dateStr = now.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  if (loading) {
    return (
      <section className="p-4 sm:p-6 lg:p-8">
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
    <section className="p-4 sm:p-6 lg:p-8">
      {/* Achievement / Welcome Banner (new users only) */}
      <WelcomeBanner />

      {/* Greeting Banner (full width) */}
      <div className="relative">
        <GreetingBanner
          greeting={t(`greeting.${greetingKey}`, { name: firstName })}
          dateStr={dateStr}
          timeOfDay={greetingKey}
          summary={
            stats
              ? t('pipelineSummary', { count: stats.openDealsCount, plural: stats.openDealsCount !== 1 ? 's' : '', value: formatCompactCurrency(stats.totalPipelineValue) })
              : undefined
          }
        />
        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          className="absolute right-4 top-4 z-20 rounded-full bg-white/15 p-2 text-white/80 backdrop-blur-sm transition-colors hover:bg-white/25 hover:text-white"
          aria-label={t('widgetSettings.title')}
        >
          <Settings className="h-5 w-5" />
        </button>
      </div>

      {/* ── Row 1: Stat Cards ── */}
      {widgetOf('pipeline').visible && (
        <div className="mt-8" style={{ order: widgetOf('pipeline').order }}>
          <PipelineSnapshot
            stats={stats ?? null}
            loading={statsLoading}
            error={statsError}
            onRetry={refetchStats}
          />
        </div>
      )}

      {/* ── Row 2: Daily Brief (full width) ── */}
      {widgetOf('brief').visible && (
        <div className="mt-6" style={{ order: widgetOf('brief').order }}>
          <DailyBriefCard
            brief={brief ?? null}
            tier={tier}
            onRegenerate={() => dispatch(dashboardApi.util.invalidateTags(['Brief']))}
          />
        </div>
      )}

      {/* ── Main content + Sidebar ── */}
      <div className="mt-8 grid grid-cols-1 gap-8 xl:grid-cols-7">
        {/* Left column (60% on desktop) */}
        <div className="flex flex-col space-y-6 xl:col-span-4">
          {widgetOf('revenue').visible && (
            <div style={{ order: widgetOf('revenue').order }}>
              {stats && <RevenueChart data={stats.revenueTrend} />}
            </div>
          )}
          {widgetOf('attention').visible && (
            <div style={{ order: widgetOf('attention').order }}>
              <NeedsAttentionList
                cards={attention}
                onUpdate={() => dispatch(dashboardApi.util.invalidateTags(['Attention']))}
              />
            </div>
          )}
          {widgetOf('activity').visible && (
            <div style={{ order: widgetOf('activity').order }}>
              <RecentActivityFeed
                activities={activities}
                loading={activityLoading}
                error={activityError}
                onRetry={refetchActivity}
                liveIds={new Set(liveActivities.map((a) => a.id))}
              />
            </div>
          )}
          {widgetOf('heatmap').visible && (
            <div style={{ order: widgetOf('heatmap').order }}>
              {stats && <ActivityHeatmap data={stats.activityHeatmap} />}
            </div>
          )}
        </div>

        {/* Right column (40% on desktop) */}
        <div className="flex flex-col space-y-6 xl:col-span-3">
          <QuickActions showVoice={hasVoice} />
          {widgetOf('wins').visible && (
            <div style={{ order: widgetOf('wins').order }}>
              {stats && <RecentWins wins={stats.recentWins} />}
            </div>
          )}
          {widgetOf('winrate').visible && (
            <div style={{ order: widgetOf('winrate').order }}>
              {stats && <WinRateChart data={stats.winRateTrend} currentRate={stats.winRate30d} />}
            </div>
          )}
          {widgetOf('proposals').visible && (
            <div style={{ order: widgetOf('proposals').order }}>
              {stats && <ProposalDonut data={stats.proposalBreakdown} />}
            </div>
          )}
          {widgetOf('funnel').visible && (
            <div style={{ order: widgetOf('funnel').order }}>
              {stats && <PipelineFunnel data={stats.pipelineFunnel} stageConversion={stats.stageConversion} dealVelocity={stats.dealVelocity} />}
            </div>
          )}
          {widgetOf('schedule').visible && (
            <div style={{ order: widgetOf('schedule').order }}>
              <TodaySchedule />
            </div>
          )}
          {widgetOf('reminders').visible && (
            <div style={{ order: widgetOf('reminders').order }}>
              <ReminderPanel
                reminders={reminders}
                tier={tier}
                onUpdate={() => dispatch(dashboardApi.util.invalidateTags(['Reminders']))}
              />
            </div>
          )}
        </div>
      </div>

      <DashboardSettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />

    </section>
  );
}
