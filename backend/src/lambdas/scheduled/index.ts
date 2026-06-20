import { GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import { logger } from '@/lib/logger';
import { getHourInTimezone } from '@/lib/timestamps';
import { ddb, TABLE } from '@/lib/ddb';
import { canUseFeature } from '@/constants';
import type { Tier } from '@/constants';
import { workspaceRepository } from '@/features/workspaces/workspace.repository';
import { membershipRepository } from '@/features/workspaces/membership.repository';
import { subscriptionRepository } from '@/features/workspaces/subscription.repository';
import { userRepository } from '@/features/auth/auth.repository';
import { billingRepository } from '@/features/billing/billing.repository';
import { notifyExcessMembersOnDowngrade } from '@/features/billing/downgradeNotification';
import { generateBriefForUser } from '@/features/dashboard/brief.generator';
import { detectForWorkspace } from '@/features/dashboard/reminder.detector';
import { sesService } from '@/lib/ses';
import { processDigests } from '@/features/notifications/digest.processor';
import { reconcileDodoSubscriptions } from '@/features/billing/dodoReconciliation';
import { nudgeService } from '@/features/onboarding/nudge.service';
import { voiceRepository } from '@/features/voice/voice.repository';
import { deleteObject } from '@/lib/s3';

export const handler = async (): Promise<void> => {
  logger.info('Scheduled job started');

  const workspaces = await workspaceRepository.listAll();
  logger.info(`Processing ${workspaces.length} workspaces`);

  // Process workspaces in parallel (M-38)
  await Promise.all(
    workspaces.map(async (workspace) => {
      try {
        const tier = (workspace.tier ?? 'free') as Tier;

        // Reminders: solo/team
        if (canUseFeature(tier, 'smart_reminders')) {
          await detectForWorkspace(workspace.workspaceId);
        }

        // Brief generation: solo/team
        if (canUseFeature(tier, 'ai_daily_brief')) {
          const members = await membershipRepository.listByWorkspace(workspace.workspaceId);

          await Promise.all(
            members.map(async (member) => {
              try {
                const user = await userRepository.getById(member.userId);
                if (!user) return;
                if (user.briefEnabled === false) return;

                const userTimezone = user.timezone ?? 'UTC';
                const briefHour = user.briefHour ?? 6;

                // Check if current UTC hour matches the user's preferred brief hour in their timezone
                const userLocalHour = getHourInTimezone(userTimezone);
                if (userLocalHour !== briefHour) return;

                const brief = await generateBriefForUser(workspace.workspaceId, member.userId);

                // S15.03: Send brief via email after successful generation
                if (brief && user.email) {
                  try {
                    const html = sesService.templates.dailyBrief({
                      name: user.name.split(' ')[0] ?? user.name,
                      date: brief.date,
                      narrative: brief.narrative,
                      priorityDeals: brief.priorityDeals,
                      totalOpenDeals: brief.totalOpenDeals,
                      totalOpenValue: brief.totalOpenValue,
                    });
                    await sesService.sendEmail({
                      to: user.email,
                      subject: `Your Daily Brief — ${brief.date}`,
                      html,
                    });
                  } catch (emailErr) {
                    logger.warn('Brief email delivery failed', {
                      workspaceId: workspace.workspaceId,
                      userId: member.userId,
                      error: emailErr,
                    });
                  }
                }
              } catch (err) {
                logger.error('Brief generation failed for user', {
                  workspaceId: workspace.workspaceId,
                  userId: member.userId,
                  error: err,
                });
              }
            }),
          );
        }
      } catch (err) {
        logger.error('Scheduled job failed for workspace', {
          workspaceId: workspace.workspaceId,
          error: err,
        });
      }
    }),
  );

  // Notification digest emails
  try {
    await processDigests(workspaces);
  } catch (err) {
    logger.error('Digest processing failed', { error: err });
  }

  // Onboarding nudge emails (Fix 5.6) — run every 6 hours
  try {
    const shouldNudge = await checkAndSetReconciliation('onboarding_nudges', 6 * 3600 * 1000);
    if (shouldNudge) {
      await nudgeService.processOnboardingNudges();
    }
  } catch (err) {
    logger.error('Onboarding nudge processing failed', { error: err });
  }

  // GAP-47: Trial expiration and reminder emails — run hourly
  try {
    const shouldCheckTrials = await checkAndSetReconciliation('trial_expiry', 3600 * 1000);
    if (shouldCheckTrials) {
      const now = new Date();
      const nowIso = now.toISOString();

      for (const workspace of workspaces) {
        try {
          const sub = await billingRepository.getSubscription(workspace.workspaceId);
          if (!sub || sub.status !== 'trialing' || !sub.trialExpiresAt) continue;

          const expiresAt = new Date(sub.trialExpiresAt);
          const msRemaining = expiresAt.getTime() - now.getTime();
          const daysRemaining = Math.ceil(msRemaining / (24 * 3600 * 1000));

          // Trial expired — downgrade to free
          if (msRemaining <= 0) {
            await billingRepository.updateSubscription(workspace.workspaceId, {
              tier: 'free' as Tier,
              status: 'canceled',
              cancelAtPeriodEnd: false,
            });
            await subscriptionRepository.updateTier(workspace.workspaceId, 'free');
            await workspaceRepository.update(workspace.workspaceId, { tier: 'free', updatedAt: nowIso });
            logger.info('Trial expired — downgraded to free', {
              workspaceId: workspace.workspaceId,
            });

            // Send trial expired email to owner
            const owner = await userRepository.getById(workspace.ownerId);
            if (owner?.email) {
              const html = sesService.templates.trialExpired({
                name: owner.name.split(' ')[0] ?? owner.name,
              });
              await sesService.sendEmail({
                to: owner.email,
                subject: 'Your Salesler trial has ended',
                html,
              }).catch((err: unknown) => { logger.warn('Trial expiry email failed', { workspaceId: workspace.workspaceId, error: err }); });
            }
            continue;
          }

          // Send reminder at 3 days and 1 day before expiry
          if (daysRemaining === 3 || daysRemaining === 1) {
            const owner = await userRepository.getById(workspace.ownerId);
            if (owner?.email) {
              const html = sesService.templates.trialReminder({
                name: owner.name.split(' ')[0] ?? owner.name,
                daysRemaining,
              });
              await sesService.sendEmail({
                to: owner.email,
                subject: daysRemaining === 1
                  ? 'Your Salesler trial expires tomorrow'
                  : `Your Salesler trial ends in ${String(daysRemaining)} days`,
                html,
              }).catch((err: unknown) => { logger.warn('Trial reminder email failed', { workspaceId: workspace.workspaceId, error: err }); });
            }
          }
        } catch (err) {
          logger.warn('Trial check failed for workspace', {
            workspaceId: workspace.workspaceId,
            error: err,
          });
        }
      }
    }
  } catch (err) {
    logger.error('Trial expiry processing failed', { error: err });
  }

  // M-40: DDB-based last-reconciliation timestamp (replaces hour-based check)
  try {
    const shouldReconcile = await checkAndSetReconciliation('dodo_reconciliation', 24 * 3600 * 1000);
    if (shouldReconcile) {
      await reconcileDodoSubscriptions();
    }
  } catch (err) {
    logger.error('Dodo reconciliation failed', { error: err });
  }

  // GAP-54: Auto-downgrade expired subscriptions (cancelled + past period end)
  try {
    const shouldCheckExpiry = await checkAndSetReconciliation('subscription_expiry', 3600 * 1000); // hourly
    if (shouldCheckExpiry) {
      const now = new Date().toISOString();
      for (const workspace of workspaces) {
        try {
          const sub = await billingRepository.getSubscription(workspace.workspaceId);
          if (!sub) continue;

          // Check if subscription period has ended with cancel flag
          if (sub.cancelAtPeriodEnd && sub.currentPeriodEnd && sub.currentPeriodEnd < now) {
            // Downgrade to free
            const previousTier = sub.tier;
            await billingRepository.updateSubscription(workspace.workspaceId, {
              tier: 'free' as Tier,
              status: 'canceled',
              cancelAtPeriodEnd: false,
            });
            await subscriptionRepository.updateTier(workspace.workspaceId, 'free');
            await workspaceRepository.update(workspace.workspaceId, { tier: 'free', updatedAt: new Date().toISOString() });
            logger.info('Subscription expired — downgraded to free', {
              workspaceId: workspace.workspaceId,
              previousTier,
            });

            // G8: Warn owner if member count exceeds new tier's seat limit
            await notifyExcessMembersOnDowngrade(workspace.workspaceId, previousTier, 'free').catch(
              (err: unknown) => { logger.warn('Excess member notification failed', { workspaceId: workspace.workspaceId, error: err }); },
            );
          }

          // GAP-55 safety net: downgrade stale past_due subscriptions (7+ days)
          if (sub.status === 'past_due' && sub.lastPaymentFailureAt) {
            const msSinceFailure = Date.now() - new Date(sub.lastPaymentFailureAt).getTime();
            if (msSinceFailure > 7 * 24 * 3600 * 1000) {
              const previousTier = sub.tier;
              await billingRepository.updateSubscription(workspace.workspaceId, {
                tier: 'free' as Tier,
                status: 'paused',
                cancelAtPeriodEnd: false,
              });
              await subscriptionRepository.updateTier(workspace.workspaceId, 'free');
              await workspaceRepository.update(workspace.workspaceId, { tier: 'free', updatedAt: new Date().toISOString() });
              logger.info('Stale past_due subscription downgraded to free', {
                workspaceId: workspace.workspaceId,
                previousTier,
                daysPastDue: Math.round(msSinceFailure / (24 * 3600 * 1000)),
              });

              // G8: Warn owner if member count exceeds new tier's seat limit
              await notifyExcessMembersOnDowngrade(workspace.workspaceId, previousTier, 'free').catch(
                (err: unknown) => { logger.warn('Excess member notification failed', { workspaceId: workspace.workspaceId, error: err }); },
              );
            }
          }
        } catch (err) {
          logger.warn('Subscription expiry check failed for workspace', {
            workspaceId: workspace.workspaceId,
            error: err,
          });
        }
      }
    }
  } catch (err) {
    logger.error('Subscription expiry processing failed', { error: err });
  }

  // S14.04: Voice memo audio S3 cleanup — run once per 24h
  try {
    const shouldCleanup = await checkAndSetReconciliation('voice_audio_cleanup', 24 * 3600 * 1000);
    if (shouldCleanup) {
      let totalCleaned = 0;
      for (const workspace of workspaces) {
        try {
          const expired = await voiceRepository.listExpiredAudio(workspace.workspaceId);
          for (const memo of expired) {
            try {
              await deleteObject(memo.audioS3Key);
              await voiceRepository.clearAudioKey(workspace.workspaceId, memo.memoId);
              totalCleaned++;
            } catch (err) {
              logger.warn('Failed to clean up voice memo audio', {
                workspaceId: workspace.workspaceId,
                memoId: memo.memoId,
                error: err,
              });
            }
          }
        } catch (err) {
          logger.warn('Failed to list expired audio for workspace', {
            workspaceId: workspace.workspaceId,
            error: err,
          });
        }
      }
      if (totalCleaned > 0) {
        logger.info(`Voice audio cleanup: deleted ${totalCleaned} expired audio files`);
      }
    }
  } catch (err) {
    logger.error('Voice audio cleanup failed', { error: err });
  }

  logger.info('Scheduled job completed');
};

/**
 * M-40: DDB-based reconciliation timestamp.
 * Returns true if enough time has elapsed since last run.
 * Atomically writes the new timestamp to prevent concurrent invocations.
 */
async function checkAndSetReconciliation(key: string, intervalMs: number): Promise<boolean> {
  const now = Date.now();

  const result = await ddb.send(
    new GetCommand({
      TableName: TABLE,
      Key: { PK: `SCHEDULED#${key}`, SK: 'LAST_RUN' },
    }),
  );

  const lastRun = (result.Item?.timestamp as number) ?? 0;
  if (now - lastRun < intervalMs) {
    logger.info(`Skipping ${key} — last run ${String(Math.round((now - lastRun) / 60000))}m ago`);
    return false;
  }

  // Write the new timestamp
  await ddb.send(
    new PutCommand({
      TableName: TABLE,
      Item: {
        PK: `SCHEDULED#${key}`,
        SK: 'LAST_RUN',
        timestamp: now,
        updatedAt: new Date().toISOString(),
      },
    }),
  );

  return true;
}
