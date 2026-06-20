import { env } from './env';
import { MESSAGES } from './messages';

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

export const sesService = {
  templates: {
    verifyEmail({ name, verifyUrl }: { name: string; verifyUrl: string }): string {
      return emailWrapper(`
        <h2>${MESSAGES.email.verifyEmail.heading}</h2>
        <p>Hi ${escapeHtml(name)},</p>
        <p>${MESSAGES.email.verifyEmail.body}</p>
        <p style="text-align:center;margin:32px 0">
          <a href="${escapeHtml(verifyUrl)}" style="${btnStyle}">${MESSAGES.email.verifyEmail.button}</a>
        </p>
        <p style="color:#64748b;font-size:14px">${MESSAGES.email.verifyEmail.footer}</p>
      `);
    },

    resetPassword({ name, resetUrl }: { name: string; resetUrl: string }): string {
      return emailWrapper(`
        <h2>${MESSAGES.email.resetPassword.heading}</h2>
        <p>Hi ${escapeHtml(name)},</p>
        <p>${MESSAGES.email.resetPassword.body}</p>
        <p style="text-align:center;margin:32px 0">
          <a href="${escapeHtml(resetUrl)}" style="${btnStyle}">${MESSAGES.email.resetPassword.button}</a>
        </p>
        <p style="color:#64748b;font-size:14px">${MESSAGES.email.resetPassword.footer}</p>
      `);
    },

    welcome({ name }: { name: string }): string {
      return emailWrapper(`
        <h2>${MESSAGES.email.welcome.heading}</h2>
        <p>Hi ${escapeHtml(name)},</p>
        <p>${MESSAGES.email.welcome.body}</p>
        <p style="text-align:center;margin:32px 0">
          <a href="${escapeHtml(env.APP_URL)}/dashboard" style="${btnStyle}">${MESSAGES.email.welcome.button}</a>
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
        <h2>${escapeHtml(MESSAGES.email.teamInvite.subject(workspaceName))}</h2>
        <p>${escapeHtml(inviterName)} (${escapeHtml(inviterEmail)}) invited you to join <strong>${escapeHtml(workspaceName)}</strong> on Salesler as a <strong>${escapeHtml(role)}</strong>.</p>
        ${messageBlock}
        <p style="text-align:center;margin:32px 0">
          <a href="${escapeHtml(inviteUrl)}" style="${btnStyle}">${MESSAGES.email.teamInvite.button}</a>
        </p>
        <p style="color:#64748b;font-size:14px">${MESSAGES.email.teamInvite.footer}</p>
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
        ? `<p style="text-align:center;margin:32px 0"><a href="${escapeHtml(linkUrl)}" style="${btnStyle}">${MESSAGES.email.notification.viewDetails}</a></p>`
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
        <p style="color:#64748b;font-size:13px"><strong>${String(totalOpenDeals)}</strong> open deal${totalOpenDeals !== 1 ? 's' : ''} &middot; <strong>${pipelineValue}</strong> pipeline value</p>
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
        : `Your free trial ends in ${String(daysRemaining)} days. Subscribe to keep all your Solo features including AI email classification, follow-up drafts, voice memos, and more.`;
      return emailWrapper(`
        <h2>${MESSAGES.email.trial.reminderSubject(daysRemaining)}</h2>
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
        <h2>${MESSAGES.email.trial.expiredSubject}</h2>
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

    // G3/G8: Notify owner when downgrade leaves excess members
    downgradeExcessMembers({
      name,
      newTier,
      seatLimit,
      memberCount,
      excessCount,
      teamUrl,
    }: {
      name: string;
      newTier: string;
      seatLimit: number;
      memberCount: number;
      excessCount: number;
      teamUrl: string;
    }): string {
      return emailWrapper(`
        <h2>Action needed: Downgrade with excess members</h2>
        <p>Hi ${escapeHtml(name)},</p>
        <p>Your workspace has been downgraded to the <strong>${escapeHtml(newTier)}</strong> plan, which supports <strong>${String(seatLimit)}</strong> seat${seatLimit !== 1 ? 's' : ''}. You currently have <strong>${String(memberCount)}</strong> member${memberCount !== 1 ? 's' : ''} &mdash; <strong>${String(excessCount)}</strong> more than the new limit.</p>
        <p>Excess members can no longer perform actions in this workspace. Please remove ${excessCount > 1 ? 'them' : 'this member'} to stay within your plan&rsquo;s limits.</p>
        <p style="text-align:center;margin:32px 0">
          <a href="${escapeHtml(teamUrl)}" style="${btnStyle}">Manage Team</a>
        </p>
        <p style="color:#64748b;font-size:14px">Or <a href="${escapeHtml(env.APP_URL)}/settings/billing">upgrade your plan</a> to support more seats.</p>
      `);
    },
  },
};
