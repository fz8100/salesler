export interface VoiceActionItem {
  text: string;
  dueHint?: string;
}

export interface VoiceDealUpdates {
  stage?: string;
  value?: number;
  blockers?: string;
  notes: string;
}

export interface VoiceInsights {
  actionItems: VoiceActionItem[];
  dealUpdates: VoiceDealUpdates;
  sentiment: 'positive' | 'neutral' | 'concerning';
  suggestedNextStep: string;
}

export interface VoiceMemoRecord {
  workspaceId: string;
  memoId: string;
  userId: string;
  dealId?: string;
  title: string;
  audioS3Key: string;
  audioDurationSeconds: number;
  transcript: string;
  language: string;
  insights?: VoiceInsights;
  status: 'processing' | 'complete' | 'failed';
  createdAt: string;
  audioDeleteAt?: number; // TTL (Unix seconds)
}

export interface VoiceMemoEventDetail {
  workspaceId: string;
  userId: string;
  memoId: string;
  audioS3Key: string;
  dealId?: string;
}

export interface VoiceUsageRecord {
  workspaceId: string;
  minutesUsed: number;
  resetAt: string;
}
