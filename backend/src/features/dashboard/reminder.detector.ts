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
  // Deterministic ID based on deal + type — prevents duplicates even under concurrent runs
  const reminderId = `${deal.dealId}#${type}`;

  // Check if this reminder already exists (any status)
  const existing = await dashboardRepository.getReminder(workspaceId, reminderId);

  // Skip if active or snoozed — don't recreate
  if (existing && (existing.status === 'active' || existing.status === 'snoozed')) {
    return;
  }

  const now = new Date().toISOString();
  const reminder: ReminderRecord = {
    reminderId,
    workspaceId,
    userId,
    dealId: deal.dealId,
    dealName: deal.name,
    dealValue: deal.value,
    type,
    title: content.title,
    description: content.description,
    status: 'active',
    snoozeCount: existing?.snoozeCount ?? 0,
    lastFiredAt: now,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  // Deterministic SK means this is an upsert — same deal+type always writes to the same item
  await dashboardRepository.createReminder(reminder);
  logger.info('Reminder created', { workspaceId, dealId: deal.dealId, type, reminderId });
}

const REMINDER_TYPES: ReminderRecord['type'][] = ['stale_deal', 'proposal_no_reply', 'high_value_stalled'];

async function resolveRemindersForDeal(workspaceId: string, dealId: string): Promise<void> {
  // Directly look up deterministic keys instead of scanning all reminders
  for (const type of REMINDER_TYPES) {
    const reminderId = `${dealId}#${type}`;
    const reminder = await dashboardRepository.getReminder(workspaceId, reminderId);
    if (reminder && (reminder.status === 'active' || reminder.status === 'snoozed')) {
      await dashboardRepository.updateReminder(workspaceId, reminderId, {
        status: 'resolved',
        updatedAt: new Date().toISOString(),
        expiresAt: Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60,
      });
    }
  }
}
