import { anthropic, MODELS } from '@/lib/ai';
import { logger } from '@/lib/logger';
import { getTodayInTimezone } from '@/lib/timestamps';
import { recordUsage } from '@/features/ai/usage.service';
import { dealRepository } from '@/features/deals/deal.repository';
import { activityRepository } from '@/features/deals/activity.repository';
import { userRepository } from '@/features/auth/auth.repository';
import { getBrandVoiceSystemBlock } from '@/features/workspaces/brandVoice.helper';
import { dispatchNotification } from '@/features/notifications/notification.dispatcher';
import { sesService } from '@/lib/ses';
import { dashboardRepository } from './dashboard.repository';
import { BRIEF_SYSTEM_PROMPT, buildBriefUserPrompt } from './brief.prompts';
import type { BriefRecord } from './dashboard.types';
import type { ActivityRecord } from '@/features/deals/deal.types';

export async function generateBriefForUser(
  workspaceId: string,
  userId: string,
): Promise<BriefRecord | null> {
  const user = await userRepository.getById(userId);
  if (!user) return null;

  const userTimezone = user.timezone ?? 'UTC';
  const today = getTodayInTimezone(userTimezone);

  // Check existing brief — skip if already generated today (scheduler idempotency).
  // When called from regenerateBrief service, the caller increments regenerateCount
  // before calling us, so we use that as a signal to proceed with regeneration.
  const existing = await dashboardRepository.getBrief(workspaceId, userId, today);
  if (existing && existing.regenerateCount === 0) {
    return existing; // Already generated today and no regeneration requested
  }

  // Gather data
  const { items: allDeals } = await dealRepository.list(workspaceId, { limit: 200 });
  const openDeals = allDeals.filter((d) => d.status === 'open' && !d.deletedAt && !d.userArchived);

  // Get recent activities (7 days)
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const recentActivities: ActivityRecord[] = [];
  for (const deal of openDeals.slice(0, 20)) {
    const { items } = await activityRepository.listByDeal(workspaceId, deal.dealId, { limit: 5 });
    recentActivities.push(...items.filter((a) => a.createdAt >= sevenDaysAgo));
  }

  // Get wins (deals won in last 7 days)
  const wins = allDeals.filter(
    (d) => d.status === 'won' && d.wonLostAt && d.wonLostAt >= sevenDaysAgo,
  );

  // S15.06: Skip brief generation if there's no meaningful activity
  // Only skip for scheduler-triggered briefs (regenerateCount === 0 and no existing brief)
  if (!existing && recentActivities.length === 0 && wins.length === 0 && openDeals.length === 0) {
    logger.info('Brief skipped — no activity to report', { workspaceId, userId, date: today });
    return null;
  }

  const userPrompt = buildBriefUserPrompt({
    userName: user.name.split(' ')[0] ?? user.name,
    date: today,
    openDeals,
    recentActivities,
    wins,
  });

  try {
    // Build system prompt with brand voice
    const systemBlocks: { type: 'text'; text: string; cache_control?: { type: 'ephemeral' } }[] = [
      { type: 'text', text: BRIEF_SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } },
    ];
    const brandVoiceBlock = await getBrandVoiceSystemBlock(workspaceId);
    if (brandVoiceBlock) systemBlocks.push(brandVoiceBlock);

    const response = await anthropic.messages.create({
      model: MODELS.SONNET,
      max_tokens: 600,
      temperature: 0.4,
      system: systemBlocks,
      messages: [{ role: 'user', content: userPrompt }],
    });

    const narrative = response.content
      .filter((b) => b.type === 'text')
      .map((b) => b.text)
      .join('');

    await recordUsage({
      workspaceId,
      feature: 'daily_brief',
      model: MODELS.SONNET,
      usage: {
        input_tokens: response.usage.input_tokens,
        output_tokens: response.usage.output_tokens,
        cache_creation_input_tokens: (response.usage as { cache_creation_input_tokens?: number }).cache_creation_input_tokens,
        cache_read_input_tokens: (response.usage as { cache_read_input_tokens?: number }).cache_read_input_tokens,
      },
    });

    // Extract priority deals (top 3 open deals by staleness)
    const priorityDeals = openDeals
      .sort((a, b) => {
        const aAge = Date.now() - new Date(a.lastActivityAt ?? a.createdAt).getTime();
        const bAge = Date.now() - new Date(b.lastActivityAt ?? b.createdAt).getTime();
        return bAge - aAge;
      })
      .slice(0, 3)
      .map((d) => ({ dealId: d.dealId, name: d.name, reason: 'Needs follow-up' }));

    const brief: BriefRecord = {
      workspaceId,
      userId,
      date: today,
      narrative,
      priorityDeals,
      wins: wins.slice(0, 5).map((d) => ({ dealId: d.dealId, name: d.name, value: d.value })),
      totalOpenDeals: openDeals.length,
      totalOpenValue: openDeals.reduce((sum, d) => sum + d.value, 0),
      model: MODELS.SONNET,
      generatedAt: new Date().toISOString(),
      regenerateCount: existing ? existing.regenerateCount : 0,
      expiresAt: Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60, // 30 days TTL
    };

    await dashboardRepository.putBrief(brief);

    // S19.07: Dispatch daily_brief notification
    dispatchNotification({
      type: 'daily_brief',
      workspaceId,
      recipientUserIds: [userId],
      title: 'Your daily brief is ready',
      body: `${openDeals.length} open deal${openDeals.length !== 1 ? 's' : ''}, ${wins.length} win${wins.length !== 1 ? 's' : ''} this week`,
      linkUrl: '/dashboard',
      idempotencyKey: `daily_brief:${workspaceId}:${userId}:${today}`,
    }).catch((err: unknown) => { logger.warn('Failed to dispatch daily_brief notification', { err }); });

    // Send daily brief email via SES
    const emailHtml = sesService.templates.dailyBrief({
      name: user.name.split(' ')[0] ?? user.name,
      date: today,
      narrative,
      priorityDeals,
      totalOpenDeals: openDeals.length,
      totalOpenValue: openDeals.reduce((sum, d) => sum + d.value, 0),
    });
    
    sesService.sendEmail({
      to: user.email,
      subject: `Your Salesler Daily Brief - ${today}`,
      html: emailHtml,
    }).catch((err: unknown) => { logger.warn('Failed to send daily_brief email', { err }); });

    logger.info('Brief generated', { workspaceId, userId, date: today });
    return brief;
  } catch (err) {
    logger.error('Brief generation failed', { workspaceId, userId, error: err });
    return null;
  }
}
