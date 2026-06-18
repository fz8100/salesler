import crypto from 'crypto';
import { ulid } from 'ulid';
import { logger } from '@/lib/logger';
import { NotFoundError, ValidationError, ConflictError } from '@/lib/errors';
import { publishRealtimeEvent } from '@/lib/eventbridge';
import { REALTIME_EVENTS } from '@/constants/realtimeEvents';
import { notifySlack } from '@/features/slack/slack.notify';
import { dispatchNotification } from '@/features/notifications/notification.dispatcher';
import { membershipRepository } from '@/features/workspaces/membership.repository';
import { env } from '@/lib/env';
import { sesService } from '@/lib/ses';
import { putObject } from '@/lib/s3';
import { auditLog } from '@/features/audit/audit.service';
import type { AuthContext } from '@/features/auth/auth.types';
import { proposalRepository } from './proposal.repository';
import { proposalAnalyticsRepository } from './proposalAnalytics.repository';
import { quotaService } from '@/features/ai/quota.service';
import type { ProposalRecord, ProposalShareRecord } from './proposal.types';
import type { SendProposalInput } from './proposal.schemas';
import type { AuthCtx } from './proposal.helpers';

function generateShareToken(): string {
  return crypto.randomBytes(24).toString('base64url');
}

export const proposalSharingService = {
  // ─── Send Proposal ───

  async sendProposal(
    ctx: AuthCtx,
    proposalId: string,
    input: SendProposalInput,
  ): Promise<{ shareUrl: string; sentAt: string }> {
    const proposal = await proposalRepository.getById(ctx.workspaceId, proposalId);
    if (!proposal) {
      throw new NotFoundError('Proposal not found');
    }

    if (proposal.status === 'generating') {
      throw new ValidationError('Proposal is still generating — wait until it is ready');
    }

    // Generate a URL-safe share token
    const token = generateShareToken();
    const now = new Date().toISOString();
    const expiresAt = new Date(
      Date.now() + input.expiryDays * 24 * 60 * 60 * 1000,
    ).toISOString();

    const shareRecord: ProposalShareRecord = {
      token,
      proposalId,
      workspaceId: ctx.workspaceId,
      recipientEmail: input.recipientEmail,
      recipientName: input.recipientName,
      expiresAt,
      revoked: false,
      createdAt: now,
    };

    await proposalRepository.createShare(shareRecord);

    await proposalRepository.update(ctx.workspaceId, proposal.SK, {
      status: 'sent',
      sentAt: now,
      sentTo: input.recipientEmail,
      sentToName: input.recipientName,
      shareToken: token,
      shareExpiresAt: expiresAt,
      updatedAt: now,
    });

    const shareUrl = `${env.APP_URL}/p/${token}`;

    // Send email notification (fire-and-log if it fails — don't block the response)
    const subject =
      input.subject ?? `Proposal: ${proposal.title}`;

    const escapedName = input.recipientName
      ? input.recipientName.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
      : '';
    const recipientLabel = escapedName
      ? `Hi ${escapedName},`
      : 'Hello,';

    const personalBlock = input.personalMessage
      ? `<div style="background:#f1f5f9;border-radius:8px;padding:16px;margin:16px 0;font-style:italic;color:#475569">&ldquo;${input.personalMessage.replace(/</g, '&lt;').replace(/>/g, '&gt;')}&rdquo;</div>`
      : '';

    const emailHtml = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head>
<body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f8fafc;padding:40px 20px">
    <tr><td align="center">
      <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background-color:#ffffff;border-radius:12px;border:1px solid #e2e8f0;padding:40px">
        <tr><td>
          <div style="text-align:center;margin-bottom:24px;font-size:20px;font-weight:700;color:#0f172a">Salesler</div>
          <p>${recipientLabel}</p>
          <p>You've received a proposal: <strong>${proposal.title.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</strong></p>
          ${personalBlock}
          <p style="text-align:center;margin:32px 0">
            <a href="${shareUrl}" style="display:inline-block;padding:12px 32px;background-color:#10b981;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;font-size:16px">View Proposal</a>
          </p>
          <p style="color:#64748b;font-size:14px">This proposal link expires in ${input.expiryDays} days. Reply to this email if you have any questions.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

    sesService
      .sendEmail({ to: input.recipientEmail, subject, html: emailHtml })
      .catch((err: unknown) => { logger.warn('Failed to send proposal email', {
          err,
          proposalId,
          to: input.recipientEmail,
        }); });

    auditLog(ctx as unknown as AuthContext, {
      eventType: 'proposal.sent',
      entityType: 'proposal',
      entityId: proposalId,
      metadata: { proposalTitle: proposal.title, recipientEmail: input.recipientEmail },
    }).catch((err: unknown) => { logger.warn('Failed to write audit log', { err }); });

    logger.info('Proposal sent', {
      proposalId,
      workspaceId: ctx.workspaceId,
      recipientEmail: input.recipientEmail,
    });

    return { shareUrl, sentAt: now };
  },

  // ─── Get Share Link (without sending email) ───

  async getShareLink(
    ctx: AuthCtx,
    proposalId: string,
  ): Promise<{ shareUrl: string }> {
    const proposal = await proposalRepository.getById(ctx.workspaceId, proposalId);
    if (!proposal) {
      throw new NotFoundError('Proposal not found');
    }

    // If a share token already exists and is not expired, reuse it
    if (proposal.shareToken && proposal.shareExpiresAt) {
      if (new Date(proposal.shareExpiresAt) > new Date()) {
        return { shareUrl: `${env.APP_URL}/p/${proposal.shareToken}` };
      }
    }

    // Generate a fresh token (30-day default)
    const token = generateShareToken();
    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

    const shareRecord: ProposalShareRecord = {
      token,
      proposalId,
      workspaceId: ctx.workspaceId,
      recipientEmail: proposal.sentTo ?? '',
      recipientName: proposal.sentToName,
      expiresAt,
      revoked: false,
      createdAt: now,
    };

    await proposalRepository.createShare(shareRecord);
    await proposalRepository.update(ctx.workspaceId, proposal.SK, {
      shareToken: token,
      shareExpiresAt: expiresAt,
      updatedAt: now,
    });

    return { shareUrl: `${env.APP_URL}/p/${token}` };
  },

  // ─── Public: Get Proposal by Token ───

  async getProposalByToken(
    token: string,
  ): Promise<{ proposal: ProposalRecord; share: ProposalShareRecord }> {
    const share = await proposalRepository.getShareByToken(token);

    if (!share) {
      throw new NotFoundError('Proposal not found or link is invalid');
    }

    if (share.revoked) {
      throw new ValidationError('This proposal link has been revoked');
    }

    if (new Date(share.expiresAt) < new Date()) {
      // Emit proposal.expired event (fire-and-forget)
      publishRealtimeEvent([`workspace:${share.workspaceId}`], {
        type: REALTIME_EVENTS.PROPOSAL_EXPIRED,
        proposalId: share.proposalId,
        workspaceId: share.workspaceId,
        expiredAt: share.expiresAt,
      }).catch((err: unknown) => { logger.warn('Failed to broadcast proposal expired event', { err, proposalId: share.proposalId }); });
      throw new ValidationError('This proposal link has expired');
    }

    const proposal = await proposalRepository.getById(share.workspaceId, share.proposalId);
    if (!proposal) {
      throw new NotFoundError('Proposal not found');
    }

    return { proposal, share };
  },

  // ─── Public: Record View Event ───

  async recordViewEvent(
    token: string,
    ip?: string,
    userAgent?: string,
    referrer?: string,
  ): Promise<void> {
    const share = await proposalRepository.getShareByToken(token);
    if (!share || share.revoked || new Date(share.expiresAt) < new Date()) {
      // Silently ignore invalid/expired tokens for view tracking
      return;
    }

    // Free tier: no view tracking per spec
    const usage = await quotaService.getProposalUsage(share.workspaceId);
    if (usage.tier === 'free') {
      logger.info('Skipping view tracking for free tier', { workspaceId: share.workspaceId, token });
      return;
    }

    const eventId = ulid();
    const now = new Date().toISOString();

    const proposal = await proposalRepository.getById(share.workspaceId, share.proposalId);
    if (!proposal) return;

    // Record view event
    await proposalAnalyticsRepository.createViewEvent({
      eventId,
      proposalId: share.proposalId,
      workspaceId: share.workspaceId,
      token,
      ip,
      userAgent,
      referrer,
      createdAt: now,
    });

    // Update proposal view count and status if first time viewed
    const newStatus =
      proposal.status === 'sent' ? 'viewed' : proposal.status;

    await proposalRepository.update(share.workspaceId, proposal.SK, {
      viewCount: (proposal.viewCount ?? 0) + 1,
      lastViewedAt: now,
      ...(newStatus !== proposal.status ? { status: newStatus } : {}),
      updatedAt: now,
    });

    // Broadcast realtime event to workspace (fire-and-forget)
    publishRealtimeEvent([`workspace:${share.workspaceId}`], {
      type: REALTIME_EVENTS.PROPOSAL_VIEWED,
      proposalId: share.proposalId,
      workspaceId: share.workspaceId,
      viewCount: (proposal.viewCount ?? 0) + 1,
      viewedAt: now,
    }).catch((err: unknown) => { logger.warn('Failed to broadcast proposal viewed event', { err, proposalId: share.proposalId }); });

    // Notify Slack on first view (status transition to 'viewed')
    if (newStatus !== proposal.status) {
      notifySlack({
        workspaceId: share.workspaceId,
        event: 'proposal_viewed',
        dealName: proposal.dealName ?? proposal.title,
        contactName: proposal.contactName,
      }).catch((err: unknown) => { logger.warn('Failed to send Slack proposal viewed notification', { err, proposalId: share.proposalId }); });

      // Dispatch in-app/email/push notification
      membershipRepository.listByWorkspace(share.workspaceId).then((members) => {
        dispatchNotification({
          type: 'proposal_viewed',
          workspaceId: share.workspaceId,
          recipientUserIds: members.map((m) => m.userId),
          title: `Proposal viewed: ${proposal.dealName ?? proposal.title}`,
          body: `${proposal.contactName ?? 'Someone'} just viewed your proposal.`,
          linkUrl: `/proposals/${share.proposalId}`,
          metadata: { proposalId: share.proposalId },
          idempotencyKey: `proposal_viewed:${share.proposalId}`,
        }).catch((err: unknown) => { logger.warn('Failed to dispatch proposal viewed notification', { err, proposalId: share.proposalId }); });
      }).catch((err: unknown) => { logger.warn('Failed to list members for proposal viewed notification', { err }); });
    }

    logger.info('Proposal view event recorded', {
      proposalId: share.proposalId,
      workspaceId: share.workspaceId,
    });
  },

  // S12.07: Record scroll depth data
  async recordScrollDepth(
    token: string,
    data: { scrollDepth: number; timeOnPageMs: number; ip?: string; userAgent?: string },
  ): Promise<void> {
    const share = await proposalRepository.getShareByToken(token);
    if (!share || share.revoked || new Date(share.expiresAt) < new Date()) return;

    await proposalAnalyticsRepository.createViewEvent({
      eventId: ulid(),
      proposalId: share.proposalId,
      workspaceId: share.workspaceId,
      token,
      ip: data.ip,
      userAgent: data.userAgent,
      scrollDepth: data.scrollDepth,
      timeOnPageMs: data.timeOnPageMs,
      createdAt: new Date().toISOString(),
    });
  },

  // ─── Public: Accept Proposal (Sign) ───

  async acceptProposal(
    token: string,
    input: {
      name: string;
      email: string;
      title?: string;
      signatureBase64: string;
      agreed: true;
    },
    ip?: string,
    userAgent?: string,
  ): Promise<{ success: true }> {
    const share = await proposalRepository.getShareByToken(token);
    if (!share) {
      throw new NotFoundError('Proposal not found or link is invalid');
    }

    if (share.revoked) {
      throw new ValidationError('This proposal link has been revoked');
    }

    if (new Date(share.expiresAt) < new Date()) {
      throw new ValidationError('This proposal link has expired');
    }

    const proposal = await proposalRepository.getById(share.workspaceId, share.proposalId);
    if (!proposal) {
      throw new NotFoundError('Proposal not found');
    }

    if (proposal.status === 'accepted') {
      throw new ConflictError('This proposal has already been accepted');
    }

    const now = new Date().toISOString();

    // S12.08: Upload signature to S3 with KMS encryption instead of storing in DDB
    let signatureS3Key: string | undefined;
    try {
      const signatureBuffer = Buffer.from(
        input.signatureBase64.replace(/^data:image\/\w+;base64,/, ''),
        'base64',
      );
      signatureS3Key = `signatures/${share.workspaceId}/${share.proposalId}/${ulid()}.png`;
      await putObject(signatureS3Key, signatureBuffer, 'image/png');
    } catch (err) {
      logger.warn('Failed to upload signature to S3, falling back to DDB', { err });
    }

    // Store acceptance record (atomic with condition — prevents double-sign race)
    await proposalAnalyticsRepository.createAcceptance({
      proposalId: share.proposalId,
      workspaceId: share.workspaceId,
      signerName: input.name,
      signerEmail: input.email,
      signerTitle: input.title,
      signatureBase64: signatureS3Key ? '' : input.signatureBase64, // Clear if stored in S3
      signatureS3Key,
      ip,
      userAgent,
      createdAt: now,
    });

    // Update proposal status
    await proposalRepository.update(share.workspaceId, proposal.SK, {
      status: 'accepted',
      acceptedAt: now,
      acceptedBy: input.email,
      updatedAt: now,
    });

    // Broadcast realtime events (fire-and-forget)
    const signedPayload = {
      proposalId: share.proposalId,
      workspaceId: share.workspaceId,
      signerName: input.name,
      signerEmail: input.email,
      acceptedAt: now,
    };
    publishRealtimeEvent([`workspace:${share.workspaceId}`], {
      type: REALTIME_EVENTS.PROPOSAL_ACCEPTED,
      ...signedPayload,
    }).catch((err: unknown) => { logger.warn('Failed to broadcast proposal accepted event', {
        err,
        proposalId: share.proposalId,
      }); });
    publishRealtimeEvent([`workspace:${share.workspaceId}`], {
      type: REALTIME_EVENTS.PROPOSAL_SIGNED,
      ...signedPayload,
    }).catch((err: unknown) => { logger.warn('Failed to broadcast proposal signed event', {
        err,
        proposalId: share.proposalId,
      }); });

    notifySlack({
      workspaceId: share.workspaceId,
      event: 'proposal_signed',
      dealName: proposal.dealName ?? proposal.title,
      contactName: proposal.contactName,
      extra: { 'Signed by': `${input.name} (${input.email})` },
    }).catch((err: unknown) => { logger.warn('Failed to send Slack proposal signed notification', { err, proposalId: share.proposalId }); });

    // Dispatch in-app/email/push notification
    membershipRepository.listByWorkspace(share.workspaceId).then((members) => {
      dispatchNotification({
        type: 'proposal_signed',
        workspaceId: share.workspaceId,
        recipientUserIds: members.map((m) => m.userId),
        title: `Proposal signed: ${proposal.dealName ?? proposal.title}`,
        body: `${input.name} (${input.email}) signed the proposal.`,
        linkUrl: `/proposals/${share.proposalId}`,
        metadata: { proposalId: share.proposalId, signerName: input.name, signerEmail: input.email },
        idempotencyKey: `proposal_signed:${share.proposalId}`,
      }).catch((err: unknown) => { logger.warn('Failed to dispatch proposal signed notification', { err, proposalId: share.proposalId }); });
    }).catch((err: unknown) => { logger.warn('Failed to list members for proposal signed notification', { err }); });

    logger.info('Proposal accepted', {
      proposalId: share.proposalId,
      workspaceId: share.workspaceId,
      signerEmail: input.email,
    });

    return { success: true };
  },

  // ─── Public: Decline Proposal ───

  async declineProposal(
    token: string,
    reason?: string,
  ): Promise<{ success: true }> {
    const share = await proposalRepository.getShareByToken(token);
    if (!share) {
      throw new NotFoundError('Proposal not found or link is invalid');
    }

    if (share.revoked) {
      throw new ValidationError('This proposal link has been revoked');
    }

    const proposal = await proposalRepository.getById(share.workspaceId, share.proposalId);
    if (!proposal) {
      throw new NotFoundError('Proposal not found');
    }

    if (proposal.status === 'accepted') {
      throw new ConflictError('This proposal has already been accepted and cannot be declined');
    }

    if (proposal.status === 'rejected') {
      // Idempotent — already declined
      return { success: true };
    }

    const now = new Date().toISOString();

    await proposalRepository.update(share.workspaceId, proposal.SK, {
      status: 'rejected',
      rejectedAt: now,
      rejectionReason: reason,
      updatedAt: now,
    });

    // Broadcast realtime event (fire-and-forget)
    publishRealtimeEvent([`workspace:${share.workspaceId}`], {
      type: REALTIME_EVENTS.PROPOSAL_REJECTED,
      proposalId: share.proposalId,
      workspaceId: share.workspaceId,
      reason,
      rejectedAt: now,
    }).catch((err: unknown) => { logger.warn('Failed to broadcast proposal rejected event', {
        err,
        proposalId: share.proposalId,
      }); });

    logger.info('Proposal declined', {
      proposalId: share.proposalId,
      workspaceId: share.workspaceId,
      reason,
    });

    return { success: true };
  },
};
