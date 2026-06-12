import { SESClient, SendEmailCommand } from '@aws-sdk/client-ses';
import { env } from './env';
import { logger } from './logger';

const ses = new SESClient({ region: env.AWS_REGION });

const FROM_EMAIL = env.FROM_EMAIL ?? `noreply@${new URL(env.APP_URL).hostname}`;
// S19.13: Separate sender for notification emails (falls back to general FROM_EMAIL)
const NOTIFICATION_FROM_EMAIL = env.NOTIFICATION_FROM_EMAIL ?? FROM_EMAIL;

interface SendEmailParams {
  to: string;
  subject: string;
  html: string;
  from?: string;
}

export const sesService = {
  NOTIFICATION_FROM_EMAIL,

  async sendEmail({ to, subject, html, from }: SendEmailParams): Promise<void> {
    try {
      await ses.send(
        new SendEmailCommand({
          Source: from ?? FROM_EMAIL,
          Destination: { ToAddresses: [to] },
          Message: {
            Subject: { Data: subject, Charset: 'UTF-8' },
            Body: { Html: { Data: html, Charset: 'UTF-8' } },
          },
        }),
      );
      logger.info('Email sent', { to, subject });
    } catch (err) {
      // In dev/sandbox mode, SES may fail for unverified recipients.
      // Log but don't throw — auth flows should still complete.
      logger.error('Failed to send email', err, { to, subject });
      if (env.STAGE === 'prod') throw err;
    }
  },

  templates: {
    verifyEmail({ name, verifyUrl }: { name: string; verifyUrl: string }): string {
      return emailWrapper(`
        <h2>Verify your email</h2>
        <p>Hi ${escapeHtml(name)},</p>
        <p>Thanks for signing up for Salesler. Please verify your email address by clicking the button below.</p>
        <p style="text-align:center;margin:32px 0">
          <a href="${escapeHtml(verifyUrl)}" style="${btnStyle}">Verify Email</a>
        </p>
        <p style="color:#64748b;font-size:14px">This link expires in 24 hours. If you didn't create this account, you can ignore this email.</p>
      `);
    },

    resetPassword({ name, resetUrl }: { name: string; resetUrl: string }): string {
      return emailWrapper(`
        <h2>Reset your password</h2>
        <p>Hi ${escapeHtml(name)},</p>
        <p>We received a request to reset your password. Click the button below to choose a new one.</p>
        <p style="text-align:center;margin:32px 0">
          <a href="${escapeHtml(resetUrl)}" style="${btnStyle}">Reset Password</a>
        </p>
        <p style="color:#64748b;font-size:14px">This link expires in 1 hour. If you didn't request this, you can safely ignore this email.</p>
      `);
    },

    welcome({ name }: { name: string }): string {
      return emailWrapper(`
        <h2>Welcome to Salesler!</h2>
        <p>Hi ${escapeHtml(name)},</p>
        <p>Your email is verified and your account is ready. Start closing more deals today.</p>
        <p style="text-align:center;margin:32px 0">
          <a href="${escapeHtml(env.APP_URL)}/dashboard" style="${btnStyle}">Go to Dashboard</a>
        </p>
      `);
    },

    teamInvite({
      inviterName,
      inviterEmail,
      workspaceName,
      role,
      inviteUrl,
      personalMessage,
    }: {
      inviterName: string;
      inviterEmail: string;
      workspaceName: string;
      role: string;
      inviteUrl: string;
      personalMessage?: string;
    }): string {
      const messageBlock = personalMessage
        ? `<div style="background-color:#f1f5f9;border-radius:8px;padding:16px;margin:16px 0;font-style:italic;color:#475569">&ldquo;${escapeHtml(personalMessage)}&rdquo;</div>`
        : '';
      return emailWrapper(`
        <h2>You&rsquo;re invited to join ${escapeHtml(workspaceName)}</h2>
        <p>${escapeHtml(inviterName)} (${escapeHtml(inviterEmail)}) invited you to join <strong>${escapeHtml(workspaceName)}</strong> on Salesler as a <strong>${escapeHtml(role)}</strong>.</p>
        ${messageBlock}
        <p style="text-align:center;margin:32px 0">
          <a href="${escapeHtml(inviteUrl)}" style="${btnStyle}">Accept Invite</a>
        </p>
        <p style="color:#64748b;font-size:14px">This invite expires in 7 days. If you weren't expecting this, you can ignore this email.</p>
      `);
    },

    notification({
      name,
      title,
      body,
      linkUrl,
    }: {
      name: string;
      title: string;
      body: string;
      linkUrl?: string;
    }): string {
      const ctaBlock = linkUrl
        ? `<p style="text-align:center;margin:32px 0"><a href="${escapeHtml(linkUrl)}" style="${btnStyle}">View Details</a></p>`
        : '';
      return emailWrapper(`
        <h2>${escapeHtml(title)}</h2>
        <p>Hi ${escapeHtml(name)},</p>
        <p>${escapeHtml(body)}</p>
        ${ctaBlock}
        <p style="color:#64748b;font-size:14px">You can manage your notification preferences in <a href="${escapeHtml(env.APP_URL)}/settings/notifications">Settings</a>.</p>
      `);
    },

    digest({
      name,
      items,
    }: {
      name: string;
      items: Array<{ title: string; body: string; linkUrl?: string }>;
    }): string {
      const listHtml = items
        .map(
          (item) =>
            `<li style="margin-bottom:12px"><strong>${escapeHtml(item.title)}</strong><br/><span style="color:#64748b">${escapeHtml(item.body)}</span>${item.linkUrl ? ` <a href="${escapeHtml(item.linkUrl)}" style="color:#10b981">View</a>` : ''}</li>`,
        )
        .join('');
      return emailWrapper(`
        <h2>Your Notification Summary</h2>
        <p>Hi ${escapeHtml(name)},</p>
        <p>Here&rsquo;s what happened since your last digest:</p>
        <ul style="padding-left:20px;list-style:disc">${listHtml}</ul>
        <p style="text-align:center;margin:32px 0">
          <a href="${escapeHtml(env.APP_URL)}/notifications" style="${btnStyle}">View All</a>
        </p>
        <p style="color:#64748b;font-size:14px">Manage preferences in <a href="${escapeHtml(env.APP_URL)}/settings/notifications">Settings</a>.</p>
      `);
    },

    dailyBrief({
      name,
      date,
      narrative,
      priorityDeals,
      totalOpenDeals,
      totalOpenValue,
    }: {
      name: string;
      date: string;
      narrative: string;
      priorityDeals: Array<{ dealId: string; name: string; reason: string }>;
      totalOpenDeals: number;
      totalOpenValue: number;
    }): string {
      const dealListHtml = priorityDeals.length > 0
        ? `<h3 style="color:#0f172a;font-size:15px;margin:24px 0 12px">Priority Deals</h3>
           <ul style="padding-left:20px;list-style:disc">${priorityDeals
            .map(
              (d) =>
                `<li style="margin-bottom:8px"><a href="${escapeHtml(env.APP_URL)}/deals/${escapeHtml(d.dealId)}" style="color:#10b981;font-weight:600">${escapeHtml(d.name)}</a><br/><span style="color:#64748b;font-size:13px">${escapeHtml(d.reason)}</span></li>`,
            )
            .join('')}</ul>`
        : '';
      const pipelineValue = totalOpenValue >= 100_00
        ? `$${(totalOpenValue / 100).toLocaleString('en-US', { maximumFractionDigits: 0 })}`
        : `$${(totalOpenValue / 100).toFixed(0)}`;
      return emailWrapper(`
        <h2>Your Daily Brief &mdash; ${escapeHtml(date)}</h2>
        <p>Hi ${escapeHtml(name)},</p>
        <div style="background-color:#f0fdf4;border-radius:8px;padding:16px;margin:16px 0;color:#166534;font-size:14px;line-height:1.6">
          ${escapeHtml(narrative)}
        </div>
        <p style="color:#64748b;font-size:13px"><strong>${totalOpenDeals}</strong> open deal${totalOpenDeals !== 1 ? 's' : ''} &middot; <strong>${pipelineValue}</strong> pipeline value</p>
        ${dealListHtml}
        <p style="text-align:center;margin:32px 0">
          <a href="${escapeHtml(env.APP_URL)}/dashboard" style="${btnStyle}">Open Dashboard</a>
        </p>
        <p style="color:#64748b;font-size:14px">You can manage brief preferences in <a href="${escapeHtml(env.APP_URL)}/settings">Settings</a>.</p>
      `);
    },

    // GAP-47: Trial reminder emails
    trialReminder({ name, daysRemaining }: { name: string; daysRemaining: number }): string {
      const urgency = daysRemaining <= 1
        ? 'Your trial expires tomorrow. Subscribe now to keep your Solo features.'
        : `Your free trial ends in ${daysRemaining} days. Subscribe to keep all your Solo features including AI email classification, follow-up drafts, voice memos, and more.`;
      return emailWrapper(`
        <h2>Your Salesler trial is ending soon</h2>
        <p>Hi ${escapeHtml(name)},</p>
        <p>${escapeHtml(urgency)}</p>
        <p style="text-align:center;margin:32px 0">
          <a href="${escapeHtml(env.APP_URL)}/settings/billing" style="${btnStyle}">Subscribe Now</a>
        </p>
        <p style="color:#64748b;font-size:14px">If you don&rsquo;t subscribe, your workspace will be downgraded to the Free plan when the trial ends.</p>
      `);
    },

    trialExpired({ name }: { name: string }): string {
      return emailWrapper(`
        <h2>Your free trial has ended</h2>
        <p>Hi ${escapeHtml(name)},</p>
        <p>Your 14-day Solo trial has expired and your workspace has been downgraded to the Free plan. Your data is safe &mdash; upgrade anytime to regain access to Solo features.</p>
        <p style="text-align:center;margin:32px 0">
          <a href="${escapeHtml(env.APP_URL)}/settings/billing" style="${btnStyle}">Upgrade to Solo</a>
        </p>
      `);
    },

    paymentFailed({ name, attempt, portalUrl }: { name: string; attempt: number; portalUrl?: string }): string {
      const messages: Record<number, { title: string; body: string }> = {
        1: {
          title: 'Payment failed',
          body: 'We were unable to process your latest payment. Please update your payment method to keep your subscription active.',
        },
        2: {
          title: 'Payment still failing',
          body: 'We tried to charge your payment method again but it was declined. Please update your payment method soon to avoid losing access to your paid features.',
        },
        3: {
          title: 'Your account has been downgraded',
          body: 'After multiple payment attempts, your subscription has been paused and your workspace has been downgraded to the Free plan. Update your payment method and resubscribe to restore your features.',
        },
      };
      const msg = messages[attempt] ?? messages[3]!;
      const ctaUrl = portalUrl ?? `${env.APP_URL}/settings/billing`;
      return emailWrapper(`
        <h2>${escapeHtml(msg.title)}</h2>
        <p>Hi ${escapeHtml(name)},</p>
        <p>${escapeHtml(msg.body)}</p>
        <p style="text-align:center;margin:32px 0">
          <a href="${escapeHtml(ctaUrl)}" style="${btnStyle}">Update Payment Method</a>
        </p>
        <p style="color:#64748b;font-size:14px">If you believe this is an error, please contact support.</p>
      `);
    },

    onboardingNudge({ name, step }: { name: string; step: number }): string {
      const stepMessages: Record<number, string> = {
        0: 'You haven&rsquo;t started setting up yet. It only takes a minute to get your pipeline auto-built.',
        1: 'You&rsquo;re almost there! Connect your email to auto-build your pipeline.',
        2: 'Just one more step — connect your calendar to detect sales meetings.',
        3: 'You&rsquo;re on the last step. Finish up and start closing deals.',
      };
      const message = stepMessages[step] ?? stepMessages[0];
      return emailWrapper(`
        <h2>Finish setting up Salesler</h2>
        <p>Hi ${escapeHtml(name)},</p>
        <p>${message}</p>
        <p style="text-align:center;margin:32px 0">
          <a href="${escapeHtml(env.APP_URL)}/onboarding" style="${btnStyle}">Continue Setup</a>
        </p>
        <p style="color:#64748b;font-size:14px">If you need help, reply to this email.</p>
      `);
    },
  },
};

const btnStyle = [
  'display:inline-block',
  'padding:12px 32px',
  'background-color:#10b981',
  'color:#ffffff',
  'text-decoration:none',
  'border-radius:8px',
  'font-weight:600',
  'font-size:16px',
].join(';');

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function emailWrapper(body: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head>
<body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f8fafc;padding:40px 20px">
    <tr><td align="center">
      <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background-color:#ffffff;border-radius:12px;border:1px solid #e2e8f0;padding:40px">
        <tr><td>
          <div style="text-align:center;margin-bottom:24px;font-size:20px;font-weight:700;color:#0f172a">Salesler</div>
          ${body}
        </td></tr>
      </table>
      <p style="margin-top:24px;color:#94a3b8;font-size:12px;text-align:center">Salesler &mdash; AI-native sales OS</p>
    </td></tr>
  </table>
</body>
</html>`;
}
