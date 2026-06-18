export interface BriefRecord {
  workspaceId: string;
  userId: string;
  date: string; // YYYY-MM-DD
  narrative: string;
  priorityDeals: { dealId: string; name: string; reason: string }[];
  wins: { dealId: string; name: string; value: number }[];
  totalOpenDeals: number;
  totalOpenValue: number;
  model: string;
  generatedAt: string;
  regenerateCount: number; // 0-3
  expiresAt: number; // TTL in seconds
}

export interface AttentionDismissRecord {
  workspaceId: string;
  userId: string;
  dealId: string;
  action: 'snoozed' | 'dismissed';
  snoozeUntil?: string; // ISO
  createdAt: string;
  expiresAt: number; // TTL in seconds
}

export interface ReminderRecord {
  reminderId: string;
  workspaceId: string;
  userId: string;
  dealId: string;
  dealName: string;
  dealValue: number;
  type: 'stale_deal' | 'proposal_no_reply' | 'high_value_stalled' | 'meeting_followup' | 're_engagement';
  title: string;
  description: string;
  status: 'active' | 'snoozed' | 'dismissed' | 'resolved';
  snoozeUntil?: string;
  snoozeCount: number; // 0-3
  lastFiredAt: string;
  createdAt: string;
  updatedAt: string;
  expiresAt?: number; // TTL for resolved reminders (30 days)
}

export interface AttentionCard {
  dealId: string;
  dealName: string;
  value: number;
  stage: string;
  stageName: string;
  score: number; // 0-100
  factors: string[];
  factorBreakdown: { factor: string; points: number }[];
  aiReason?: string; // Pro/Team only
}

export interface BriefPreferences {
  timezone: string;
  briefEnabled: boolean;
  briefHour: number;
}

export interface StageConversion {
  from: string;
  to: string;
  rate: number;
  fromCount: number;
  toCount: number;
}

export interface DealVelocity {
  stage: string;
  avgDays: number;
  dealCount: number;
}
