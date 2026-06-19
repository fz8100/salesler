export type InboxChannel = 'email' | 'slack' | 'twitter_dm' | 'linkedin_dm';

export interface EmailRecord {
  emailId: string;
  workspaceId: string;
  integrationEmail: string;
  messageId: string;
  threadId: string;
  from: string;
  fromName?: string;
  to: string[];
  cc?: string[];
  subject: string;
  bodyText?: string;
  bodyHtml?: string;
  snippet: string;
  direction: 'inbound' | 'outbound';
  channel: InboxChannel;
  isRead: boolean;
  dealId?: string;
  dealName?: string;
  contactId?: string;
  archivedAt?: string;
  snoozedUntil?: string;
  _search: string;
  receivedAt: string;
  createdAt: string;
  // AI classification fields (set after ai-worker classifies inbound email)
  isSalesEmail?: boolean;
  classificationConfidence?: number;
  classificationCategory?: 'lead' | 'negotiation' | 'scheduling' | 'proposal' | 'customer_question' | 'not_sales' | 'promotional';
  isLikelyNewsletter?: boolean;
  attachments?: {
    attachmentId: string;
    filename: string;
    contentType: string;
    size: number;
    s3Key: string;
  }[];
}
