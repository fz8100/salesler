export interface DealRecord {
  dealId: string;
  workspaceId: string;
  name: string;
  value: number; // cents
  stage: string; // stage ID
  stageName: string; // denormalized stage name
  contactId?: string;
  contactName?: string;
  companyId?: string;
  companyName?: string;
  ownerId?: string;
  ownerName?: string;
  closeDate?: string;
  notes?: string;
  notesEditedAt?: string;
  notesEditedBy?: string;
  snoozedUntil?: string;
  tags: string[];
  source: 'auto_email' | 'manual' | 'imported' | 'chrome_extension' | 'auto_dm' | 'slack_command' | 'auto_slack';
  sourceEmailId?: string;         // emailId that triggered auto-creation
  sourceClassifierConfidence?: number; // 0-1 AI confidence at time of creation
  aiSuggestedStage?: string;      // initial stage suggested by AI
  userArchived?: boolean;         // true when user marks "not a deal"
  status: 'open' | 'won' | 'lost';
  wonLostReason?: string;
  wonLostAt?: string;
  daysInStage: number;
  stageEnteredAt: string;
  _search: string;
  lastActivityAt?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface ActivityRecord {
  activityId: string;
  dealId: string;
  workspaceId: string;
  type:
    | 'created'
    | 'stage_changed'
    | 'value_updated'
    | 'note_added'
    | 'email_received'
    | 'email_sent'
    | 'proposal_sent'
    | 'proposal_viewed'
    | 'proposal_signed'
    | 'status_changed'
    | 'meeting_scheduled'
    | 'slack_received'
    | 'slack_sent'
    | 'twitter_dm_received'
    | 'twitter_dm_sent'
    | 'linkedin_dm_received'
    | 'linkedin_dm_sent';
  title: string;
  description?: string;
  metadata?: Record<string, unknown>;
  userId?: string;
  userName?: string;
  createdAt: string;
}

export interface PipelineStage {
  id: string;
  name: string;
  color: string;
  order: number;
  isTerminal: boolean;
  terminalType: 'won' | 'lost' | null;
}

export interface PipelineStagesRecord {
  workspaceId: string;
  stages: PipelineStage[];
  updatedAt: string;
}

export const DEFAULT_STAGES: PipelineStage[] = [
  { id: 'new', name: 'New', color: '#94a3b8', order: 1, isTerminal: false, terminalType: null },
  { id: 'qualified', name: 'Qualified', color: '#3b82f6', order: 2, isTerminal: false, terminalType: null },
  { id: 'proposal', name: 'Proposal', color: '#8b5cf6', order: 3, isTerminal: false, terminalType: null },
  { id: 'negotiation', name: 'Negotiation', color: '#f59e0b', order: 4, isTerminal: false, terminalType: null },
  { id: 'won', name: 'Closed Won', color: '#10b981', order: 5, isTerminal: true, terminalType: 'won' },
  { id: 'lost', name: 'Closed Lost', color: '#ef4444', order: 6, isTerminal: true, terminalType: 'lost' },
];
