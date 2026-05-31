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

  NOTIFICATION_CREATED: 'notification.created',

  AI_GENERATION_PROGRESS: 'ai.generation_progress',
  AI_GENERATION_DONE: 'ai.generation_done',
} as const;

export type RealtimeEventType = (typeof REALTIME_EVENTS)[keyof typeof REALTIME_EVENTS];
