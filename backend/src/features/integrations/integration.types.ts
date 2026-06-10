export const INTEGRATION_TYPES = ['gmail', 'google_calendar', 'slack', 'dodo'] as const;
export type IntegrationType = (typeof INTEGRATION_TYPES)[number];

export type IntegrationStatus = 'connected' | 'disconnected' | 'error' | 'expired';

export interface IntegrationRecord {
  workspaceId: string;
  type: IntegrationType;
  userId: string;
  email: string;
  status: IntegrationStatus;
  encryptedCredentials?: string;
  syncFrequencySeconds?: number;
  initialSyncDays?: number;
  lastSyncedUid?: number;
  lastSuccessAt?: string;
  lastFailureAt?: string;
  lastError?: string;
  consecutiveFailures: number;
  connectedAt: string;
  connectedBy: string;
  disconnectedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SyncEventRecord {
  workspaceId: string;
  integrationEmail: string;
  syncId: string;
  status: 'started' | 'completed' | 'failed';
  emailsFetched?: number;
  emailsIngested?: number;
  durationMs?: number;
  error?: string;
  startedAt: string;
  completedAt?: string;
}
