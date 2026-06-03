import { ulid } from 'ulid';
import { logger } from '@/lib/logger';
import { dealRepository } from '@/features/deals/deal.repository';
import { activityRepository } from '@/features/deals/activity.repository';
import { proposalRepository } from '@/features/proposals/proposal.repository';
import { membershipRepository } from '@/features/workspaces/membership.repository';
import { dashboardRepository } from './dashboard.repository';
import type { ReminderRecord } from './dashboard.types';
import type { DealRecord } from '@/features/deals/deal.types';

// Stage cadence in days
const STAGE_CADENCE: Record<string, number> = {
  new: 7,
  qualified: 5,
  proposal: 4,
  negotiation: 3,
};
const DEFAULT_CADENCE = 7;

export async function detectForWorkspace(workspaceId: string): Promise<void> {
  const members = await membershipRepository.listByWorkspace(workspaceId);
  const { items: allDeals } = await dealRepository.list(workspaceId, { limit: 200 });
  const openDeals = allDeals.filter((d) => d.status === 'open' && !d.deletedAt && !d.userArchived);

  const now = Date.now();
  const oneDayAgo = new Date(now - 24 * 60 * 60 * 1000).toISOString();

  // Fetch all proposals once outside the loop to avoid N+1 queries (H-13)
  const { items: allProposals } = await proposalRepository.list(workspaceId, { limit: 200 });

  for (const deal of openDeals) {
    // L-15: Explicitly look up the workspace owner instead of assuming members[0]
    const ownerMember = members.find((m) => m.role === 'owner');
    const ownerId = deal.ownerId ?? ownerMember?.userId;
    if (!ownerId) continue;

    const lastActivityDate = deal.lastActivityAt ?? deal.createdAt;
    const daysSinceActivity = Math.floor((now - new Date(lastActivityDate).getTime()) / (1000 * 60 * 60 * 24));

    // Auto-resolve existing reminders if deal has activity within last 24h
    if (lastActivityDate >= oneDayAgo) {
      await resolveRemindersForDeal(workspaceId, deal.dealId);
      continue;
    }

    // 1. Stale deal check
    const cadence = STAGE_CADENCE[deal.stage] ?? DEFAULT_CADENCE;
    if (daysSinceActivity > cadence) {
      await maybeCreateReminder(workspaceId, ownerId, deal, 'stale_deal', {
        title: `${deal.name} needs attention`,
        description: `No activity for ${daysSinceActivity} days in ${deal.stageName} stage`,
      });
    }

    // 2. Proposal no reply
    const dealProposals = allProposals.filter((p) => p.dealId === deal.dealId);
    for (const proposal of dealProposals) {
      if (proposal.status === 'viewed' && proposal.lastViewedAt) {
        const daysSinceViewed = Math.floor(
          (now - new Date(proposal.lastViewedAt).getTime()) / (1000 * 60 * 60 * 24),
        );
        if (daysSinceViewed >= 3) {
          // Check if outbound email sent since view
          const { items: activities } = await activityRepository.listByDeal(workspaceId, deal.dealId, { limit: 10 });
          const hasOutboundSinceView = activities.some(
            (a) => a.type === 'email_sent' && a.createdAt > proposal.lastViewedAt!,
          );
          if (!hasOutboundSinceView) {
            await maybeCreateReminder(workspaceId, ownerId, deal, 'proposal_no_reply', {
              title: `Follow up on viewed proposal`,
              description: `${deal.name} — proposal viewed ${daysSinceViewed} days ago with no reply`,
            });
          }
        }
      }
    }

    // 3. High value stalled
    if (deal.value >= 500000 && daysSinceActivity > 5) {
      await maybeCreateReminder(workspaceId, ownerId, deal, 'high_value_stalled', {
        title: `High-value deal stalling`,
        description: `${deal.name} ($${(deal.value / 100).toFixed(0)}) has had no activity for ${daysSinceActivity} days`,
      });
    }
  }
}

async function maybeCreateReminder(
  workspaceId: string,
  userId: string,
  deal: DealRecord,
  type: ReminderRecord['type'],
  content: { title: string; description: string },
): Promise<void> {
  // Check for existing active/snoozed reminder of same type for this deal
  const existing = await dashboardRepository.findActiveReminderByDealAndType(workspaceId, deal.dealId, type);
  if (existing) return;

  const reminder: ReminderRecord = {
    reminderId: `rem_${ulid()}`,
    workspaceId,
    userId,
    dealId: deal.dealId,
    dealName: deal.name,
    dealValue: deal.value,
    type,
    title: content.title,
    description: content.description,
    status: 'active',
    snoozeCount: 0,
    lastFiredAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  await dashboardRepository.createReminder(reminder);
  logger.info('Reminder created', { workspaceId, dealId: deal.dealId, type, reminderId: reminder.reminderId });
}

async function resolveRemindersForDeal(workspaceId: string, dealId: string): Promise<void> {
  const reminders = await dashboardRepository.listReminders(workspaceId);
  const dealReminders = reminders.filter(
    (r) => r.dealId === dealId && (r.status === 'active' || r.status === 'snoozed'),
  );

  for (const reminder of dealReminders) {
    await dashboardRepository.updateReminder(workspaceId, reminder.reminderId, {
      status: 'resolved',
      updatedAt: new Date().toISOString(),
      expiresAt: Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60,
    });
  }
}
