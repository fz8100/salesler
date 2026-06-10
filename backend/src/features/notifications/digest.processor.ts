import { logger } from '@/lib/logger';
import { sesService } from '@/lib/ses';
import { userRepository } from '@/features/auth/auth.repository';
import { membershipRepository } from '@/features/workspaces/membership.repository';
import { pushRepository } from './push.repository';

interface WorkspaceSummary {
  workspaceId: string;
  tier: string;
}

/**
 * Process pending digest emails for all workspaces.
 * Called hourly by the scheduled Lambda.
 */
export async function processDigests(workspaces: WorkspaceSummary[]): Promise<void> {
  let sent = 0;

  for (const workspace of workspaces) {
    try {
      const members = await membershipRepository.listByWorkspace(workspace.workspaceId);

      for (const member of members) {
        try {
          const items = await pushRepository.drainDigest(
            member.userId,
            workspace.workspaceId,
          );

          if (items.length === 0) continue;

          const user = await userRepository.getById(member.userId);
          if (!user?.email) continue;

          const digestItems = items.map((item) => ({
            title: (item.title as string) ?? 'Notification',
            body: (item.body as string) ?? '',
            linkUrl: item.linkUrl as string | undefined,
          }));

          const html = sesService.templates.digest({
            name: user.name,
            items: digestItems,
          });

          await sesService.sendEmail({
            to: user.email,
            subject: `Salesler: ${items.length} notification${items.length === 1 ? '' : 's'}`,
            html,
            from: sesService.NOTIFICATION_FROM_EMAIL,
          });

          sent++;
        } catch (err) {
          logger.warn('Digest processing failed for user', {
            userId: member.userId,
            workspaceId: workspace.workspaceId,
            error: err,
          });
        }
      }
    } catch (err) {
      logger.warn('Digest processing failed for workspace', {
        workspaceId: workspace.workspaceId,
        error: err,
      });
    }
  }

  if (sent > 0) {
    logger.info('Digest emails sent', { count: sent });
  }
}
