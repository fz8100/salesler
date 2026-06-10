export type NotificationType =
  | 'email_received'
  | 'proposal_viewed'
  | 'proposal_signed'
  | 'deal_slipping'
  | 'deal_won'
  | 'deal_lost'
  | 'smart_reminder'
  | 'deal_auto_created'
  | 'daily_brief'
  | 'voice_transcribed'
  | 'member_joined'
  | 'member_removed'
  // S19.08: Additional notification types
  | 'member_invited'
  | 'deal_assignment'
  | 'action_items_extracted'
  | 'ai_quota_warning'
  | 'trial_ending'
  | 'product_updates'
  | 'workspace_removal'
  | 'integration_disconnected'
  | 'billing_failure'
  | 'security_alert';

export type EmailFrequency = 'realtime' | 'digest' | 'weekly' | 'off';

export interface ChannelPreference {
  inApp: boolean;
  email: EmailFrequency;
}

export interface QuietHours {
  enabled: boolean;
  startHour: number;
  endHour: number;
  timezone: string;
}

export interface NotificationPreferences {
  preferences: Record<string, ChannelPreference>;
  quietHours: QuietHours;
  sound: boolean;
}

export interface NotificationRecord {
  notificationId: string;
  userId: string;
  workspaceId: string;
  type: NotificationType;
  title: string;
  body: string;
  linkUrl?: string;
  // S19.01: Optional icon URL for custom notification icons
  iconUrl?: string;
  metadata?: Record<string, unknown>;
  read: boolean;
  readAt?: string;
  idempotencyKey?: string;
  createdAt: string;
  ttl: number;
}

export interface NotificationPreferencesRecord {
  userId: string;
  workspaceId: string;
  preferences: Record<string, ChannelPreference>;
  quietHours: QuietHours;
  sound: boolean;
  updatedAt: string;
}

export interface PushSubscriptionRecord {
  userId: string;
  endpoint: string;
  endpointHash: string;
  keys: { p256dh: string; auth: string };
  createdAt: string;
}

export interface DispatchPayload {
  type: NotificationType;
  workspaceId: string;
  recipientUserIds: string[];
  title: string;
  body: string;
  linkUrl?: string;
  metadata?: Record<string, unknown>;
  idempotencyKey?: string;
}

/** Default preferences for new users */
export const DEFAULT_PREFERENCES: Record<string, ChannelPreference> = {
  email_received: { inApp: true, email: 'realtime' },
  proposal_viewed: { inApp: true, email: 'realtime' },
  proposal_signed: { inApp: true, email: 'realtime' },
  deal_slipping: { inApp: true, email: 'digest' },
  smart_reminder: { inApp: true, email: 'off' },
  deal_auto_created: { inApp: true, email: 'off' },
  daily_brief: { inApp: true, email: 'realtime' },
  voice_transcribed: { inApp: true, email: 'off' },
  deal_won: { inApp: true, email: 'realtime' },
  deal_lost: { inApp: true, email: 'digest' },
  member_joined: { inApp: true, email: 'off' },
  member_removed: { inApp: true, email: 'off' },
  member_invited: { inApp: true, email: 'realtime' },
  deal_assignment: { inApp: true, email: 'realtime' },
  action_items_extracted: { inApp: true, email: 'off' },
  ai_quota_warning: { inApp: true, email: 'realtime' },
  trial_ending: { inApp: true, email: 'realtime' },
  product_updates: { inApp: true, email: 'digest' },
  workspace_removal: { inApp: true, email: 'realtime' },
  integration_disconnected: { inApp: true, email: 'realtime' },
  billing_failure: { inApp: true, email: 'realtime' },
  security_alert: { inApp: true, email: 'realtime' },
};

/** Types that cannot be muted */
export const CRITICAL_TYPES: ReadonlySet<NotificationType> = new Set([
  'billing_failure',
  'security_alert',
]);

export const DEFAULT_QUIET_HOURS: QuietHours = {
  enabled: false,
  startHour: 20,
  endHour: 8,
  timezone: 'UTC',
};
