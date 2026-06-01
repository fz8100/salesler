import type { AuditLogEntry } from './audit.types';

type DescriptionFn = (log: AuditLogEntry) => string;

const meta = (log: AuditLogEntry, key: string): string =>
  String(log.metadata?.[key] ?? '');

const TEMPLATES: Record<string, DescriptionFn> = {
  // Auth
  'auth.login': (log) => `${log.userName ?? 'User'} signed in`,
  'auth.login_failed': (log) => `Failed login attempt for ${meta(log, 'email')}`,
  'auth.logout': (log) => `${log.userName ?? 'User'} signed out`,
  'auth.password_changed': (log) => `${log.userName ?? 'User'} changed their password`,
  'auth.password_reset_requested': (log) => `Password reset requested for ${meta(log, 'email')}`,
  'auth.password_reset_completed': (log) => `${log.userName ?? 'User'} reset their password`,
  'auth.session_revoked': (log) => `${log.userName ?? 'User'} revoked a session`,

  // Workspace & Team
  'workspace.created': (log) => `${log.userName ?? 'User'} created workspace "${meta(log, 'workspaceName')}"`,
  'workspace.deleted': (log) => `${log.userName ?? 'User'} deleted workspace "${meta(log, 'workspaceName')}"`,
  'workspace.settings_updated': (log) => `${log.userName ?? 'User'} updated workspace settings`,
  'member.invited': (log) => `${log.userName ?? 'User'} invited ${meta(log, 'email')} as ${meta(log, 'role')}`,
  'member.invite_resent': (log) => `${log.userName ?? 'User'} resent invite`,
  'member.invite_cancelled': (log) => `${log.userName ?? 'User'} cancelled an invite`,
  'member.joined': (log) => `${log.userName ?? 'User'} joined the workspace`,
  'member.removed': (log) => `${log.userName ?? 'User'} removed ${meta(log, 'removedUserName')} from workspace`,
  'member.role_changed': (log) =>
    `${log.userName ?? 'User'} changed ${meta(log, 'targetUserName')}'s role from ${meta(log, 'oldRole')} to ${meta(log, 'newRole')}`,

  // Stages
  'stage.created': (log) => `${log.userName ?? 'User'} created stage "${meta(log, 'stageName')}"`,
  'stage.deleted': (log) => `${log.userName ?? 'User'} deleted stage "${meta(log, 'stageName')}"`,

  // Deals
  'deal.created': (log) => `${log.userName ?? 'User'} created deal "${meta(log, 'dealName')}"`,
  'deal.updated': (log) => `${log.userName ?? 'User'} updated deal "${meta(log, 'dealName')}"`,
  'deal.stage_changed': (log) =>
    `${log.userName ?? 'User'} moved "${meta(log, 'dealName')}" from ${meta(log, 'oldStage')} to ${meta(log, 'newStage')}`,
  'deal.deleted': (log) => `${log.userName ?? 'User'} deleted deal "${meta(log, 'dealName')}"`,

  // Contacts
  'contact.created': (log) => `${log.userName ?? 'User'} created contact "${meta(log, 'contactName')}"`,
  'contact.updated': (log) => `${log.userName ?? 'User'} updated contact "${meta(log, 'contactName')}"`,
  'contact.deleted': (log) => `${log.userName ?? 'User'} deleted contact "${meta(log, 'contactName')}"`,

  // Proposals
  'proposal.created': (log) => `${log.userName ?? 'User'} created proposal "${meta(log, 'proposalTitle')}"`,
  'proposal.sent': (log) => `${log.userName ?? 'User'} sent proposal "${meta(log, 'proposalTitle')}" to ${meta(log, 'recipientEmail')}`,
  'proposal.deleted': (log) => `${log.userName ?? 'User'} deleted proposal "${meta(log, 'proposalTitle')}"`,

  // Integrations
  'integration.connected': (log) => `${log.userName ?? 'User'} connected ${meta(log, 'type')}`,
  'integration.disconnected': (log) => `${log.userName ?? 'User'} disconnected ${meta(log, 'type')}`,

  // Billing
  'billing.subscription_created': (log) => `${log.userName ?? 'User'} subscribed to ${meta(log, 'tier')} plan`,
  'billing.tier_changed': (log) =>
    `${log.userName ?? 'User'} changed plan from ${meta(log, 'oldTier')} to ${meta(log, 'newTier')}`,
  'billing.cancelled': (log) => `${log.userName ?? 'User'} cancelled subscription`,
  'billing.reactivated': (log) => `${log.userName ?? 'User'} reactivated subscription`,
};

export function describeAuditEvent(log: AuditLogEntry): string {
  const fn = TEMPLATES[log.eventType];
  if (fn) return fn(log);
  return `${log.userName ?? 'User'} performed ${log.eventType}`;
}
