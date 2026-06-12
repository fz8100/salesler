export type DmSource = 'twitter_dm' | 'linkedin_dm';

export interface DmConversationRecord {
  workspaceId: string;
  source: DmSource;
  conversationId: string;
  participantHandle: string;
  participantName: string;
  participantProfileUrl?: string;
  participantCompany?: string;
  participantRole?: string;
  isSynced: boolean;
  isGroup: boolean;
  lastMessageAt?: string;
  dealId?: string;
  contactId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DmMessageRecord {
  workspaceId: string;
  conversationId: string;
  source: DmSource;
  messageId: string;
  senderHandle: string;
  senderName: string;
  text: string;
  attachmentUrls?: string[];
  isFromSelf: boolean;
  timestamp: string;
  createdAt: string;
}
