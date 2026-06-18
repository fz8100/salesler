import { logger } from '@/lib/logger';
import { dealRepository } from '@/features/deals/deal.repository';
import { activityRepository } from '@/features/deals/activity.repository';
import { proposalRepository } from '@/features/proposals/proposal.repository';
import { membershipRepository } from '@/features/workspaces/membership.repository';
import { workspaceRepository } from '@/features/workspaces/workspace.repository';
import { dispatchNotification } from '@/features/notifications/notification.dispatcher';
import { dashboardRepository } from './dashboard.repository';
import type { ReminderRecord } from './dashboard.types';
import type { DealRecord } from '@/features/deals/deal.types';
import type { BrandVoiceTone } from '@/features/workspaces/workspace.types';

// Stage cadence in days
const STAGE_CADENCE: Record<string, number> = {
  new: 7,
  qualified: 5,
  proposal: 4,
  negotiation: 3,
};
const DEFAULT_CADENCE = 7;

// S16.02: Brand voice tone adjusts reminder language
function toneAdjust(tone: BrandVoiceTone | undefined, base: string, friendly: string, formal: string): string {
  if (tone === 'friendly' || tone === 'casual') return friendly;
  if (tone === 'formal') return formal;
  return base; // professional / custom / undefined
}

export async function detectForWorkspace(workspaceId: string): Promise<void> {
  const members = await membershipRepository.listByWorkspace(workspaceId);
  const { items: allDeals } = await dealRepository.list(workspaceId, { limit: 200 });
  const openDeals = allDeals.filter((d) => d.status === 'open' && !d.deletedAt && !d.userArchived);

  // S16.02: Load brand voice tone to shape reminder language
  const workspace = await workspaceRepository.getById(workspaceId);
  const tone = workspace?.brandVoice?.tone;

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
        title: toneAdjust(tone,
          `${deal.name} needs attention`,
          `Hey! ${deal.name} could use some love`,
          `Action required: ${deal.name} requires attention`,
        ),
        description: toneAdjust(tone,
          `No activity for ${daysSinceActivity} days in ${deal.stageName} stage`,
          `It's been ${daysSinceActivity} days since anything happened in ${deal.stageName} — time to check in!`,
          `No activity recorded for ${daysSinceActivity} days during the ${deal.stageName} stage. Please review.`,
        ),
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
          const lastViewed = proposal.lastViewedAt;
          const hasOutboundSinceView = activities.some(
            (a) => a.type === 'email_sent' && a.createdAt > lastViewed,
          );
          if (!hasOutboundSinceView) {
            await maybeCreateReminder(workspaceId, ownerId, deal, 'proposal_no_reply', {
              title: toneAdjust(tone,
                `Follow up on viewed proposal`,
                `They looked at your proposal — follow up!`,
                `Proposal follow-up recommended`,
              ),
              description: toneAdjust(tone,
                `${deal.name} — proposal viewed ${daysSinceViewed} days ago with no reply`,
                `${deal.name} viewed your proposal ${daysSinceViewed} days ago but hasn't replied yet`,
                `The proposal for ${deal.name} was viewed ${daysSinceViewed} days ago. No response has been received.`,
              ),
            });
          }
        }
      }
    }

    // 3. High value stalled
    if (deal.value >= 500000 && daysSinceActivity > 5) {
      await maybeCreateReminder(workspaceId, ownerId, deal, 'high_value_stalled', {
        title: toneAdjust(tone,
          `High-value deal stalling`,
          `Big deal alert — ${deal.name} is stalling`,
          `Priority: High-value deal requires immediate attention`,
        ),
        description: toneAdjust(tone,
          `${deal.name} ($${(deal.value / 100).toFixed(0)}) has had no activity for ${daysSinceActivity} days`,
          `${deal.name} ($${(deal.value / 100).toFixed(0)}) hasn't had any activity for ${daysSinceActivity} days — don't let this one slip!`,
          `${deal.name} ($${(deal.value / 100).toFixed(0)}) has had no recorded activity for ${daysSinceActivity} days. Prompt action is advised.`,
        ),
      });
    }

    // 4. Meeting follow-up — recent meeting activity with no follow-up within 24h
    const { items: recentActivities } = await activityRepository.listByDeal(workspaceId, deal.dealId, { limit: 10 });
    const latestMeeting = recentActivities.find((a) => a.type === 'meeting_scheduled');
    if (latestMeeting) {
      const hoursSinceMeeting = Math.floor((now - new Date(latestMeeting.createdAt).getTime()) / (1000 * 60 * 60));
      const hasFollowupAfterMeeting = recentActivities.some(
        (a) => (a.type === 'email_sent' || a.type === 'note_added') && a.createdAt > latestMeeting.createdAt,
      );
      if (hoursSinceMeeting >= 24 && hoursSinceMeeting <= 72 && !hasFollowupAfterMeeting) {
        await maybeCreateReminder(workspaceId, ownerId, deal, 'meeting_followup', {
          title: toneAdjust(tone,
            `Follow up after meeting`,
            `Don't forget to follow up on your meeting!`,
            `Meeting follow-up action required`,
          ),
          description: toneAdjust(tone,
            `${deal.name} — meeting ${String(Math.floor(hoursSinceMeeting / 24))} day(s) ago with no follow-up`,
            `You had a meeting about ${deal.name} ${String(Math.floor(hoursSinceMeeting / 24))} day(s) ago — time to send a follow-up!`,
            `A meeting regarding ${deal.name} occurred ${String(Math.floor(hoursSinceMeeting / 24))} day(s) ago. No follow-up has been recorded.`,
          ),
        });
      }
    }

    // 5. Re-engagement — cold deals with no activity for 14+ days
    if (daysSinceActivity >= 14 && !deal.snoozedUntil) {
      await maybeCreateReminder(workspaceId, ownerId, deal, 're_engagement', {
        title: toneAdjust(tone,
          `Re-engage cold deal`,
          `Time to warm up ${deal.name}!`,
          `Re-engagement recommended: ${deal.name}`,
        ),
        description: toneAdjust(tone,
          `${deal.name} has had no activity for ${daysSinceActivity} days — consider reaching out`,
          `${deal.name} has gone quiet for ${daysSinceActivity} days — a quick check-in could make a difference!`,
          `${deal.name} has had no activity for ${daysSinceActivity} days. Please consider initiating contact.`,
        ),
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

  // S19.06: Dispatch smart_reminder notification
  dispatchNotification({
    type: 'smart_reminder',
    workspaceId,
    recipientUserIds: [userId],
    title: content.title,
    body: content.description,
    linkUrl: `/deals/${deal.dealId}`,
    metadata: { dealId: deal.dealId, reminderType: type },
    idempotencyKey: `reminder:${reminderId}:${new Date().toISOString().slice(0, 10)}`,
  }).catch((err: unknown) => { logger.warn('Failed to dispatch reminder notification', { err, reminderId }); });

  logger.info('Reminder created', { workspaceId, dealId: deal.dealId, type, reminderId });
}

const REMINDER_TYPES: ReminderRecord['type'][] = ['stale_deal', 'proposal_no_reply', 'high_value_stalled', 'meeting_followup', 're_engagement'];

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
