export type FollowupTone = 'formal' | 'friendly' | 'casual';
export type FollowupLength = 'short' | 'medium' | 'long';

export interface FollowupDraftEventDetail {
  draftId: string;
  workspaceId: string;
  userId: string;
  dealId?: string;
  threadId?: string;
  tone: FollowupTone;
  length: FollowupLength;
}

export interface ThreadMessageContext {
  direction: 'inbound' | 'outbound';
  fromName?: string;
  from: string;
  bodyText?: string;
  snippet: string;
  receivedAt: string;
}

export interface FollowupContext {
  dealName?: string;
  dealStage?: string;
  dealValue?: number;
  contactName?: string;
  companyName?: string;
  threadMessages?: ThreadMessageContext[];
}
