export const REALTIME_EVENTS = {
  DEAL_CREATED: 'deal.created',
  DEAL_UPDATED: 'deal.updated',
  DEAL_STAGE_CHANGED: 'deal.stage_changed',
  DEAL_DELETED: 'deal.deleted',
  DEAL_AUTO_CREATED: 'deal.auto_created',

  EMAIL_RECEIVED: 'email.received',
  EMAIL_THREAD_UPDATED: 'email.thread_updated',

  PROPOSAL_VIEWED: 'proposal.viewed',
  PROPOSAL_SIGNED: 'proposal.signed',
  PROPOSAL_STREAMING: 'proposal.streaming',
  PROPOSAL_COMPLETED: 'proposal.completed',
  PROPOSAL_GENERATION_PROGRESS: 'proposal.generation.progress',
  PROPOSAL_GENERATION_COMPLETE: 'proposal.generation.complete',
  PROPOSAL_GENERATION_FAILED: 'proposal.generation.failed',
  PROPOSAL_ACCEPTED: 'proposal.accepted',
  PROPOSAL_REJECTED: 'proposal.rejected',
  PROPOSAL_EXPIRED: 'proposal.expired',

  FOLLOWUP_DRAFT_PROGRESS: 'followup.draft.progress',
  FOLLOWUP_DRAFT_DELTA: 'followup.draft.delta',
  FOLLOWUP_DRAFT_COMPLETE: 'followup.draft.complete',
  FOLLOWUP_DRAFT_FAILED: 'followup.draft.failed',

  VOICE_MEMO_PROGRESS: 'voice.memo.progress',
  VOICE_MEMO_COMPLETE: 'voice.memo.complete',
  VOICE_MEMO_FAILED: 'voice.memo.failed',

  NOTIFICATION_CREATED: 'notification.created',
  NOTIFICATION_READ: 'notification.read',

  MEMBER_JOINED: 'member.joined',
  MEMBER_REMOVED: 'member.removed',
  PRESENCE_UPDATE: 'presence.update',

  AI_GENERATION_PROGRESS: 'ai.generation_progress',
  AI_GENERATION_DONE: 'ai.generation_done',

  BRIEF_READY: 'brief.ready',
  REMINDER_CREATED: 'reminder.created',

  SLACK_MESSAGE_RECEIVED: 'slack.message_received',
  SLACK_CONNECTED: 'slack.connected',

  DM_RECEIVED: 'dm.received',
  DM_CONVERSATION_UPDATED: 'dm.conversation_updated',

  BILLING_TIER_CHANGED: 'billing.tier_changed',
  BILLING_PAYMENT_FAILED: 'billing.payment_failed',

  SYNC_STARTED: 'sync.started',
  SYNC_PROGRESS: 'sync.progress',
  SYNC_COMPLETE: 'sync.complete',
  SYNC_ERROR: 'sync.error',
} as const;

export type RealtimeEventType = (typeof REALTIME_EVENTS)[keyof typeof REALTIME_EVENTS];
