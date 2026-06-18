import { dealRepository } from '@/features/deals/deal.repository';
import { proposalRepository } from '@/features/proposals/proposal.repository';
import { auditRepository } from '@/features/audit/audit.repository';
import { stagesRepository } from '@/features/deals/stages.repository';
import type { AuthContext } from '@/features/auth/auth.types';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const FOURTEEN_DAYS_MS = 14 * 24 * 60 * 60 * 1000;
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const NINETY_DAYS_MS = 90 * 24 * 60 * 60 * 1000;
const FETCH_LIMIT = 200;

const EXCLUDED_EVENT_PREFIXES = ['auth.', 'billing.', 'workspace.', 'member.'];

export interface RevenueTrendPoint {
  date: string;
  won: number;
  pipeline: number;
  proposals: number;
}

export interface WinRateTrendPoint {
  week: string;
  rate: number;
}

export interface PipelineFunnelStage {
  stage: string;
  count: number;
  value: number;
}

export interface ProposalBreakdown {
  draft: number;
  sent: number;
  viewed: number;
  accepted: number;
  rejected: number;
}

export interface StageConversion {
  from: string;
  to: string;
  rate: number;
  fromCount: number;
  toCount: number;
}

export interface DealVelocity {
  stage: string;
  avgDays: number;
  dealCount: number;
}

export interface DashboardStats {
  totalPipelineValue: number;
  totalPipelineChange: number;
  dealsThisWeek: number;
  proposalsSent7d: number;
  winRate30d: number;
  winRateSampleSize: number;
  openDealsCount: number;
  wonCount30d: number;
  lostCount30d: number;
  revenueTrend: RevenueTrendPoint[];
  winRateTrend: WinRateTrendPoint[];
  pipelineFunnel: PipelineFunnelStage[];
  proposalBreakdown: ProposalBreakdown;
  forecastedRevenue: number;
  avgDealSize: number;
  avgCloseDays: number;
  stageConversion: StageConversion[];
  dealVelocity: DealVelocity[];
  /** 12-week sparkline arrays for metric cards */
  dealsSparkline: number[];
  revenueSparkline: number[];
  proposalsSparkline: number[];
  recentWins: { dealId: string; name: string; value: number; wonLostAt: string }[];
  activityHeatmap: { hour: number; day: number; count: number }[];
}

export interface ActivityItem {
  id: string;
  eventType: string;
  description: string;
  entityType?: string;
  entityId?: string;
  userName?: string;
  timestamp: string;
}

export async function computeStats(ctx: AuthContext): Promise<DashboardStats> {
  // Parallelize independent DDB reads (H-15)
  const [{ items: allDeals }, { items: proposals }] = await Promise.all([
    dealRepository.list(ctx.workspaceId, { limit: FETCH_LIMIT }),
    proposalRepository.list(ctx.workspaceId, { limit: FETCH_LIMIT }),
  ]);

  const nonDeleted = allDeals.filter((d) => !d.deletedAt && !d.userArchived);

  const now = Date.now();
  const sevenDaysAgo = new Date(now - SEVEN_DAYS_MS).toISOString();
  const thirtyDaysAgo = new Date(now - THIRTY_DAYS_MS).toISOString();

  // Total pipeline value — open deals only
  const openDeals = nonDeleted.filter((d) => d.status === 'open');
  const totalPipelineValue = openDeals.reduce((sum, d) => sum + d.value, 0);

  // Deals created this week
  const dealsThisWeek = nonDeleted.filter((d) => d.createdAt >= sevenDaysAgo).length;

  // Win rate — deals closed in last 30 days
  const recentClosed = nonDeleted.filter(
    (d) => (d.status === 'won' || d.status === 'lost') && d.wonLostAt && d.wonLostAt >= thirtyDaysAgo,
  );
  const wonCount = recentClosed.filter((d) => d.status === 'won').length;
  const lostCount = recentClosed.filter((d) => d.status === 'lost').length;
  const winRateSampleSize = wonCount + lostCount;
  const winRate30d = winRateSampleSize > 0 ? Math.round((wonCount / winRateSampleSize) * 100) : 0;

  // Proposals sent in last 7 days
  const proposalsSent7d = proposals.filter((p) => p.sentAt && p.sentAt >= sevenDaysAgo).length;

  // Pipeline change vs prior week
  const fourteenDaysAgo = new Date(now - FOURTEEN_DAYS_MS).toISOString();
  const thisWeekValue = openDeals
    .filter((d) => d.createdAt >= sevenDaysAgo)
    .reduce((sum, d) => sum + d.value, 0);
  const priorWeekValue = openDeals
    .filter((d) => d.createdAt >= fourteenDaysAgo && d.createdAt < sevenDaysAgo)
    .reduce((sum, d) => sum + d.value, 0);
  const totalPipelineChange =
    priorWeekValue > 0 ? Math.round(((thisWeekValue - priorWeekValue) / priorWeekValue) * 100) : 0;

  // ── Revenue trend (last 30 days, stacked: won / pipeline / proposals) ──
  const revenueTrend: RevenueTrendPoint[] = [];
  for (let i = 29; i >= 0; i--) {
    const dayDate = new Date(now - i * 24 * 60 * 60 * 1000);
    const dayStr = dayDate.toISOString().split('T')[0] ?? '';
    const dayNext = new Date(dayDate.getTime() + 24 * 60 * 60 * 1000).toISOString().split('T')[0] ?? '';
    // Won deals (closed-won revenue)
    const won = nonDeleted
      .filter((d) => d.status === 'won' && d.wonLostAt && d.wonLostAt >= dayStr && d.wonLostAt < dayNext)
      .reduce((sum, d) => sum + d.value, 0);
    // New pipeline (deals created)
    const pipeline = nonDeleted
      .filter((d) => d.createdAt >= dayStr && d.createdAt < dayNext)
      .reduce((sum, d) => sum + d.value, 0);
    // Proposals created
    const proposalsValue = proposals
      .filter((p) => p.createdAt >= dayStr && p.createdAt < dayNext)
      .reduce((sum, p) => sum + (p.pricing?.totalCents ?? 0), 0);
    revenueTrend.push({ date: dayStr, won, pipeline, proposals: proposalsValue });
  }

  // ── Win rate trend (last 12 weeks) ──
  const winRateTrend: WinRateTrendPoint[] = [];
  for (let w = 11; w >= 0; w--) {
    const weekEnd = new Date(now - w * 7 * 24 * 60 * 60 * 1000);
    const weekStart = new Date(weekEnd.getTime() - 7 * 24 * 60 * 60 * 1000);
    const weekStartStr = weekStart.toISOString();
    const weekEndStr = weekEnd.toISOString();
    const weekClosed = nonDeleted.filter(
      (d) => (d.status === 'won' || d.status === 'lost') && d.wonLostAt && d.wonLostAt >= weekStartStr && d.wonLostAt < weekEndStr,
    );
    const weekWon = weekClosed.filter((d) => d.status === 'won').length;
    const weekTotal = weekClosed.length;
    const weekRate = weekTotal > 0 ? Math.round((weekWon / weekTotal) * 100) : 0;
    const label = `W${12 - w}`;
    winRateTrend.push({ week: label, rate: weekRate });
  }

  // ── Pipeline funnel (deal counts per stage) ──
  // Group open deals by stageName, preserving order by stage field
  const stageMap = new Map<string, { stage: string; count: number; value: number }>();
  for (const deal of openDeals) {
    const key = deal.stageName || deal.stage;
    const existing = stageMap.get(key);
    if (existing) {
      existing.count += 1;
      existing.value += deal.value;
    } else {
      stageMap.set(key, { stage: key, count: 1, value: deal.value });
    }
  }
  const pipelineFunnel: PipelineFunnelStage[] = Array.from(stageMap.values());

  // ── Proposal breakdown by status ──
  const proposalBreakdown: ProposalBreakdown = { draft: 0, sent: 0, viewed: 0, accepted: 0, rejected: 0 };
  for (const p of proposals) {
    if (p.status in proposalBreakdown) {
      proposalBreakdown[p.status as keyof ProposalBreakdown] += 1;
    }
  }

  // ── Forecasted revenue (weighted by stage win probability) ──
  const stagesRecord = await stagesRepository.get(ctx.workspaceId);
  const sortedStages = [...stagesRecord.stages].sort((a, b) => a.order - b.order);
  const nonTerminalStages = sortedStages.filter((s) => !s.isTerminal);
  const forecastedRevenue = openDeals.reduce((sum, deal) => {
    const stageIndex = nonTerminalStages.findIndex((s) => s.id === deal.stage);
    const totalStages = nonTerminalStages.length;
    const probability = totalStages > 0 ? (stageIndex + 1) / (totalStages + 1) : 0;
    if (stageIndex >= 0) {
      return sum + Math.round(deal.value * probability);
    }
    return sum;
  }, 0);

  // ── Average deal size ──
  const avgDealSize = openDeals.length > 0 ? Math.round(totalPipelineValue / openDeals.length) : 0;

  // ── Average days to close (won deals in last 90 days) ──
  const ninetyDaysAgo = new Date(now - NINETY_DAYS_MS).toISOString();
  const wonLast90d = nonDeleted.filter(
    (d) => d.status === 'won' && d.wonLostAt && d.wonLostAt >= ninetyDaysAgo,
  );
  const totalCloseDays = wonLast90d.reduce((sum, deal) => {
    if (deal.wonLostAt && deal.createdAt) {
      return sum + (new Date(deal.wonLostAt).getTime() - new Date(deal.createdAt).getTime()) / 86400000;
    }
    return sum;
  }, 0);
  const avgCloseDays =
    wonLast90d.length > 0 ? Math.round((totalCloseDays / wonLast90d.length) * 10) / 10 : 0;

  // ── Stage conversion (adjacent non-terminal stages, last 90 days) ──
  const recentDeals = nonDeleted.filter(
    (d) =>
      (d.createdAt >= ninetyDaysAgo) ||
      (d.wonLostAt && d.wonLostAt >= ninetyDaysAgo),
  );
  const stageCountMap = new Map<string, number>();
  for (const deal of recentDeals) {
    const key = deal.stage;
    stageCountMap.set(key, (stageCountMap.get(key) ?? 0) + 1);
  }
  const stageConversion: StageConversion[] = [];
  for (let i = 0; i < nonTerminalStages.length - 1; i++) {
    const fromId = nonTerminalStages[i].id;
    const toId = nonTerminalStages[i + 1].id;
    const fromCount = stageCountMap.get(fromId) ?? 0;
    const toCount = stageCountMap.get(toId) ?? 0;
    const rate = fromCount > 0 ? Math.round((toCount / fromCount) * 100) : 0;
    stageConversion.push({
      from: nonTerminalStages[i].name,
      to: nonTerminalStages[i + 1].name,
      rate,
      fromCount,
      toCount,
    });
  }

  // ── Deal velocity (avg days in stage for open deals) ──
  const stageDaysMap = new Map<string, { totalDays: number; count: number }>();
  for (const deal of openDeals) {
    const existing = stageDaysMap.get(deal.stage) ?? { totalDays: 0, count: 0 };
    existing.totalDays += Math.floor((Date.now() - new Date(deal.stageEnteredAt).getTime()) / 86400000);
    existing.count += 1;
    stageDaysMap.set(deal.stage, existing);
  }
  const dealVelocity: DealVelocity[] = nonTerminalStages.map((stage) => {
    const data = stageDaysMap.get(stage.id);
    const avgDays = data && data.count > 0 ? Math.round((data.totalDays / data.count) * 10) / 10 : 0;
    return {
      stage: stage.name,
      avgDays,
      dealCount: data?.count ?? 0,
    };
  });

  // ── Recent wins (last 30 days, top 5) ──
  const thirtyDaysAgoDate = new Date(now - THIRTY_DAYS_MS).toISOString();
  const recentWins = nonDeleted
    .filter((d) => d.status === 'won' && d.wonLostAt && d.wonLostAt >= thirtyDaysAgoDate)
    .sort((a, b) => (a.wonLostAt! < b.wonLostAt! ? 1 : -1))
    .slice(0, 5)
    .map((d) => ({
      dealId: d.dealId,
      name: d.name,
      value: d.value,
      wonLostAt: d.wonLostAt!,
    }));

  // ── Activity heatmap (hour × day aggregation from fetchActivity) ──
  const activityEntries = await fetchActivity(ctx, FETCH_LIMIT);
  const heatmapMap = new Map<string, { hour: number; day: number; count: number }>();
  for (const entry of activityEntries) {
    const date = new Date(entry.timestamp);
    const hour = date.getHours();
    const day = date.getDay();
    const key = `${day}-${hour}`;
    const existing = heatmapMap.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      heatmapMap.set(key, { hour, day, count: 1 });
    }
  }
  const activityHeatmap = Array.from(heatmapMap.values());

  // ── 12-week sparkline arrays (matching Opsler pattern) ──
  const dealsSparkline: number[] = [];
  const revenueSparkline: number[] = [];
  const proposalsSparkline: number[] = [];
  for (let w = 11; w >= 0; w--) {
    const weekEnd = new Date(now - w * 7 * 24 * 60 * 60 * 1000);
    const weekStart = new Date(weekEnd.getTime() - 7 * 24 * 60 * 60 * 1000);
    const wStartStr = weekStart.toISOString();
    const wEndStr = weekEnd.toISOString();

    dealsSparkline.push(
      nonDeleted.filter((d) => d.createdAt >= wStartStr && d.createdAt < wEndStr).length,
    );
    revenueSparkline.push(
      nonDeleted
        .filter((d) => d.status === 'won' && d.wonLostAt && d.wonLostAt >= wStartStr && d.wonLostAt < wEndStr)
        .reduce((sum, d) => sum + d.value, 0),
    );
    proposalsSparkline.push(
      proposals.filter((p) => p.createdAt >= wStartStr && p.createdAt < wEndStr).length,
    );
  }

  return {
    totalPipelineValue,
    totalPipelineChange,
    dealsThisWeek,
    proposalsSent7d,
    winRate30d,
    winRateSampleSize,
    openDealsCount: openDeals.length,
    wonCount30d: wonCount,
    lostCount30d: lostCount,
    revenueTrend,
    winRateTrend,
    pipelineFunnel,
    proposalBreakdown,
    forecastedRevenue,
    avgDealSize,
    avgCloseDays,
    stageConversion,
    dealVelocity,
    dealsSparkline,
    revenueSparkline,
    proposalsSparkline,
    recentWins,
    activityHeatmap,
  };
}

export async function fetchActivity(ctx: AuthContext, limit: number): Promise<ActivityItem[]> {
  // Over-fetch to account for filtered-out admin events
  const { items: entries } = await auditRepository.list(ctx.workspaceId, { limit: limit * 2 });

  return entries
    .filter((e) => !EXCLUDED_EVENT_PREFIXES.some((prefix) => e.eventType.startsWith(prefix)))
    .slice(0, limit)
    .map((e) => ({
      id: e.auditLogId,
      eventType: e.eventType,
      description: e.humanDescription ?? e.eventType,
      entityType: e.entityType,
      entityId: e.entityId,
      userName: e.userName,
      timestamp: e.timestamp,
    }));
}
