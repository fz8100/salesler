export interface SlackCredentials {
  botToken: string;
  userToken?: string;
  botUserId: string;
  teamId: string;
  teamName: string;
  notificationChannelId?: string;
  scopes: string[];
}

export type SlackChannelType = 'im' | 'channel' | 'mpim' | 'group';

export interface SlackChannelRecord {
  channelId: string;
  workspaceId: string;
  integrationUserId: string;
  name: string;
  type: SlackChannelType;
  isSlackConnect: boolean;
  isMonitored: boolean;
  lastMessageAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SlackMessageRecord {
  ts: string;
  threadTs?: string;
  channelId: string;
  slackUserId: string;
  text: string;
  activityId?: string;
  contactId?: string;
  dealId?: string;
  isProcessed: boolean;
  workspaceId: string;
  createdAt: string;
  ttl: number;
}

export interface SlackStatusResponse {
  connected: boolean;
  teamName?: string;
  status?: string;
  channelsMonitored?: number;
  notificationChannelId?: string;
  lastSuccessAt?: string;
  lastError?: string;
}
