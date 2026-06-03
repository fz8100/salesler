import { dealRepository } from '@/features/deals/deal.repository';
import { proposalRepository } from '@/features/proposals/proposal.repository';
import { auditRepository } from '@/features/audit/audit.repository';
import type { AuthContext } from '@/features/auth/auth.types';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const FOURTEEN_DAYS_MS = 14 * 24 * 60 * 60 * 1000;
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const FETCH_LIMIT = 200;

const EXCLUDED_EVENT_PREFIXES = ['auth.', 'billing.', 'workspace.', 'member.'];

export interface DashboardStats {
  totalPipelineValue: number;
  totalPipelineChange: number;
  dealsThisWeek: number;
  proposalsSent7d: number;
  winRate30d: number;
  winRateSampleSize: number;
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

  return {
    totalPipelineValue,
    totalPipelineChange,
    dealsThisWeek,
    proposalsSent7d,
    winRate30d,
    winRateSampleSize,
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
