const KEYS = {
  apiKey: 'salesler_api_key',
  apiUrl: 'salesler_api_url',
  syncState: 'salesler_sync_state',
  messageQueue: 'salesler_message_queue',
  authExpired: 'salesler_auth_expired',
  updateRequired: 'salesler_update_required',
  latestVersion: 'salesler_latest_version',
  recentActivity: 'salesler_recent_activity',
} as const;

const DEFAULT_API_URL = 'https://api.salesler.io';

export async function getApiKey(): Promise<string | null> {
  const result = await chrome.storage.local.get(KEYS.apiKey);
  return (result[KEYS.apiKey] as string) ?? null;
}

export async function setApiKey(key: string): Promise<void> {
  await chrome.storage.local.set({ [KEYS.apiKey]: key });
}

export async function getApiUrl(): Promise<string> {
  const result = await chrome.storage.local.get(KEYS.apiUrl);
  return (result[KEYS.apiUrl] as string) || DEFAULT_API_URL;
}

export async function setApiUrl(url: string): Promise<void> {
  await chrome.storage.local.set({ [KEYS.apiUrl]: url });
}

export async function clear(): Promise<void> {
  await chrome.storage.local.remove(Object.values(KEYS));
}

// ── Sync state ───

export async function getSyncState(): Promise<Record<string, boolean>> {
  const result = await chrome.storage.local.get(KEYS.syncState);
  return (result[KEYS.syncState] as Record<string, boolean>) ?? {};
}

export async function setSyncState(state: Record<string, boolean>): Promise<void> {
  await chrome.storage.local.set({ [KEYS.syncState]: state });
}

// ── Message queue ───

export interface QueuedMessage {
  source: 'twitter_dm' | 'linkedin_dm';
  conversationId: string;
  participant: {
    handle: string;
    displayName: string;
    profileUrl?: string;
    company?: string;
    role?: string;
  };
  message: {
    text: string;
    timestamp: string;
    attachmentUrls?: string[];
    messageId?: string;
    isFromSelf: boolean;
  };
  isGroup: boolean;
  retries: number;
}

export async function getMessageQueue(): Promise<QueuedMessage[]> {
  const result = await chrome.storage.local.get(KEYS.messageQueue);
  return (result[KEYS.messageQueue] as QueuedMessage[]) ?? [];
}

export async function setMessageQueue(queue: QueuedMessage[]): Promise<void> {
  await chrome.storage.local.set({ [KEYS.messageQueue]: queue });
}

// ── Auth expired ───

export async function getAuthExpired(): Promise<boolean> {
  const result = await chrome.storage.local.get(KEYS.authExpired);
  return (result[KEYS.authExpired] as boolean) ?? false;
}

export async function setAuthExpired(expired: boolean): Promise<void> {
  await chrome.storage.local.set({ [KEYS.authExpired]: expired });
}

// ── Extension versions ───

export async function getLatestVersion(): Promise<string | null> {
  const result = await chrome.storage.local.get(KEYS.latestVersion);
  return (result[KEYS.latestVersion] as string) ?? null;
}

export async function setLatestVersion(version: string): Promise<void> {
  await chrome.storage.local.set({ [KEYS.latestVersion]: version });
}

// ── Update required ───

export async function getUpdateRequired(): Promise<boolean> {
  const result = await chrome.storage.local.get(KEYS.updateRequired);
  return (result[KEYS.updateRequired] as boolean) ?? false;
}

export async function setUpdateRequired(required: boolean): Promise<void> {
  await chrome.storage.local.set({ [KEYS.updateRequired]: required });
}

// ── Recent activity ───

export interface ActivityLogEntry {
  timestamp: string;
  type: 'message_sent' | 'message_failed' | 'heartbeat' | 'poll' | 'error';
  detail: string;
}

export async function getRecentActivity(): Promise<ActivityLogEntry[]> {
  const result = await chrome.storage.local.get(KEYS.recentActivity);
  return (result[KEYS.recentActivity] as ActivityLogEntry[]) ?? [];
}

export async function addRecentActivity(entry: ActivityLogEntry): Promise<void> {
  const existing = await getRecentActivity();
  const updated = [entry, ...existing].slice(0, 10);
  await chrome.storage.local.set({ [KEYS.recentActivity]: updated });
}
