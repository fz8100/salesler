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
  useGetStatsQuery,
  useGetActivityQuery,
} from '@/store/api/dashboardApi';
import type { ActivityItem } from '@/store/api/dashboardApi';
import { formatCompactCurrency } from '@/lib/format';
import DailyBriefCard from './DailyBriefCard';
import NeedsAttentionList from './NeedsAttentionList';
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

  const [liveActivities, setLiveActivities] = useState<ActivityItem[]>([]);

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

  useEffect(() => {
    setLiveActivities([]);
  }, [activityData]);

  useRealtime(['brief.ready', 'workspace:events'], (msg) => {
    if (msg.type === 'brief.ready') {
      dispatch(dashboardApi.util.invalidateTags(['Brief', 'Attention', 'Activity']));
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

  const { widgets, toggleWidget, moveUp, moveDown, resetToDefault } = useDashboardLayout();
  const [settingsOpen, setSettingsOpen] = useState(false);

  const loading =
    (briefLoading && !briefError) ||
    (attentionLoading && !attentionError);

  const widgetOf = (id: string) =>
    widgets.find((w) => w.id === id) ?? { id, label: '', visible: true, order: 0 };

  const now = new Date();
  const greetingKey = getGreetingKey(now.getHours());
  const dateStr = now.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  // Loading skeleton
  if (loading) {
    return (
      <section className="p-4 sm:p-6 lg:p-8 space-y-6">
        <GreetingBanner
          greeting={t(`greeting.${greetingKey}`, { name: firstName })}
          dateStr={dateStr}
          timeOfDay={greetingKey}
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-36 animate-shimmer rounded-[24px]" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7 flex flex-col gap-6">
            <div className="h-64 animate-shimmer rounded-[24px]" />
            <div className="h-48 animate-shimmer rounded-[24px]" />
          </div>
          <div className="lg:col-span-5 flex flex-col gap-6">
            <div className="h-32 animate-shimmer rounded-[24px]" />
            <div className="h-48 animate-shimmer rounded-[24px]" />
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="p-4 sm:p-6 lg:p-8 space-y-6">

      {/* ============ ROW 1: Welcome + Greeting ============ */}
      <WelcomeBanner />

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
          className="absolute right-4 top-4 z-20 rounded-full bg-white/10 p-2 text-white/60 transition-colors hover:bg-white/20 hover:text-white"
          aria-label={t('widgetSettings.title')}
        >
          <Settings className="h-4 w-4" />
        </button>
      </div>

      {/* ============ ROW 2: KPI Cards (4 columns) ============ */}
      {widgetOf('pipeline').visible && (
        <PipelineSnapshot
          stats={stats ?? null}
          loading={statsLoading}
          error={statsError}
          onRetry={refetchStats}
        />
      )}

      {/* ============ ROW 3: AI Daily Brief (full width) ============ */}
      {widgetOf('brief').visible && (
        <DailyBriefCard
          brief={brief ?? null}
          tier={tier}
          onRegenerate={() => dispatch(dashboardApi.util.invalidateTags(['Brief']))}
        />
      )}

      {/* ============ MAIN CONTENT: 2-Column Auto-Flow ============ */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* ── Left Column (60%) ── */}
        <div className="lg:col-span-7 flex flex-col gap-6">
          {widgetOf('revenue').visible && stats && <RevenueChart data={stats.revenueTrend} />}
          {widgetOf('attention').visible && (
            <NeedsAttentionList
              cards={attention}
              onUpdate={() => dispatch(dashboardApi.util.invalidateTags(['Attention']))}
            />
          )}
          {widgetOf('heatmap').visible && stats && <ActivityHeatmap data={stats.activityHeatmap} />}
          {widgetOf('funnel').visible && stats && (
            <PipelineFunnel
              data={stats.pipelineFunnel}
              stageConversion={stats.stageConversion}
              dealVelocity={stats.dealVelocity}
            />
          )}
        </div>

        {/* ── Right Column (40%) ── */}
        <div className="lg:col-span-5 flex flex-col gap-6">
          <QuickActions showVoice={hasVoice} />
          {widgetOf('proposals').visible && stats && <ProposalDonut data={stats.proposalBreakdown} />}
          {widgetOf('winrate').visible && stats && <WinRateChart data={stats.winRateTrend} currentRate={stats.winRate30d} />}
          {widgetOf('wins').visible && stats && <RecentWins wins={stats.recentWins} />}
          {widgetOf('schedule').visible && <TodaySchedule />}
          {widgetOf('activity').visible && (
            <RecentActivityFeed
              activities={activities}
              loading={activityLoading}
              error={activityError}
              onRetry={refetchActivity}
              liveIds={new Set(liveActivities.map((a) => a.id))}
            />
          )}
        </div>
      </div>

      <DashboardSettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        widgets={widgets}
        toggleWidget={toggleWidget}
        moveUp={moveUp}
        moveDown={moveDown}
        resetToDefault={resetToDefault}
      />

    </section>
  );
}
