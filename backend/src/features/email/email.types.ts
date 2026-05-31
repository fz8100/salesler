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
  isRead: boolean;
  dealId?: string;
  contactId?: string;
  _search: string;
  receivedAt: string;
  createdAt: string;
  // AI classification fields (set after ai-worker classifies inbound email)
  isSalesEmail?: boolean;
  classificationConfidence?: number;
  classificationCategory?: 'lead' | 'negotiation' | 'scheduling' | 'proposal' | 'customer_question' | 'not_sales';
}
