import type { DealRecord, ActivityRecord } from '@/features/deals/deal.types';

export interface ScoreResult {
  dealId: string;
  score: number;
  factors: string[];
  factorBreakdown: { factor: string; points: number }[];
}

interface ProposalInfo {
  dealId: string;
  status: string;
  lastViewedAt?: string;
  sentAt?: string;
}

export function scoreDeal(
  deal: DealRecord,
  activities: ActivityRecord[],
  proposals: ProposalInfo[],
): ScoreResult {
  const factors: string[] = [];
  const factorBreakdown: { factor: string; points: number }[] = [];
  let score = 0;

  const now = Date.now();
  const lastActivityDate = deal.lastActivityAt ?? deal.createdAt;
  const daysSinceActivity = Math.floor((now - new Date(lastActivityDate).getTime()) / (1000 * 60 * 60 * 24));

  // Days since last activity: +10/day after 3 days (max +50)
  if (daysSinceActivity > 3) {
    const points = Math.min((daysSinceActivity - 3) * 10, 50);
    score += points;
    factors.push(`No activity for ${daysSinceActivity} days`);
    factorBreakdown.push({ factor: 'days_inactive', points });
  }

  // Unanswered inbound email: +30
  const hasUnansweredInbound = checkUnansweredInbound(activities);
  if (hasUnansweredInbound) {
    score += 30;
    factors.push('Unanswered inbound email');
    factorBreakdown.push({ factor: 'unanswered_inbound', points: 30 });
  }

  // Proposal viewed but not signed: +25
  const dealProposals = proposals.filter((p) => p.dealId === deal.dealId);
  const hasViewedNotSigned = dealProposals.some((p) => p.status === 'viewed');
  if (hasViewedNotSigned) {
    score += 25;
    factors.push('Proposal viewed but not signed');
    factorBreakdown.push({ factor: 'proposal_viewed_not_signed', points: 25 });
  }

  // Proposal sent but not viewed 3d+: +20
  const hasSentNotViewed = dealProposals.some((p) => {
    if (p.status !== 'sent' || !p.sentAt) return false;
    const daysSinceSent = Math.floor((now - new Date(p.sentAt).getTime()) / (1000 * 60 * 60 * 24));
    return daysSinceSent >= 3;
  });
  if (hasSentNotViewed) {
    score += 20;
    factors.push('Proposal sent but not viewed for 3+ days');
    factorBreakdown.push({ factor: 'proposal_not_viewed', points: 20 });
  }

  // Stage stagnation 14d+: +15
  if (deal.daysInStage >= 14) {
    score += 15;
    factors.push(`Stuck in ${deal.stageName} for ${deal.daysInStage} days`);
    factorBreakdown.push({ factor: 'stage_stagnation', points: 15 });
  }

  // High-value deal with any factor: +10
  // $1K+ in cents = 100000 cents
  if (deal.value >= 100000 && factorBreakdown.length > 0) {
    score += 10;
    factors.push('High-value deal needs attention');
    factorBreakdown.push({ factor: 'high_value', points: 10 });
  }

  // S15.08: Snooze period just expired (within last 24h) — time to follow up
  if (deal.snoozedUntil) {
    const snoozeEnd = new Date(deal.snoozedUntil).getTime();
    const hoursSinceSnoozeEnd = (now - snoozeEnd) / (1000 * 60 * 60);
    if (hoursSinceSnoozeEnd >= 0 && hoursSinceSnoozeEnd <= 24) {
      score += 20;
      factors.push('Snooze period ended — time to follow up');
      factorBreakdown.push({ factor: 'snooze_expired', points: 20 });
    }
  }

  return {
    dealId: deal.dealId,
    score: Math.min(score, 100),
    factors,
    factorBreakdown,
  };
}

function checkUnansweredInbound(activities: ActivityRecord[]): boolean {
  // Check if last inbound email has no subsequent outbound
  let lastInboundIdx = -1;
  for (let i = 0; i < activities.length; i++) {
    const activity = activities[i];
    if (!activity) continue;
    if (activity.type === 'email_received') {
      lastInboundIdx = i;
      break; // activities are sorted newest first
    }
  }
  if (lastInboundIdx === -1) return false;

  // Check if there's an outbound after (before in the array since newest first)
  for (let i = 0; i < lastInboundIdx; i++) {
    const activity = activities[i];
    if (!activity) continue;
    if (activity.type === 'email_sent') {
      return false;
    }
  }
  return true;
}

export function scoreDeals(
  deals: DealRecord[],
  activitiesMap: Map<string, ActivityRecord[]>,
  proposals: ProposalInfo[],
): ScoreResult[] {
  return deals
    .map((deal) => scoreDeal(deal, activitiesMap.get(deal.dealId) ?? [], proposals))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score);
}
