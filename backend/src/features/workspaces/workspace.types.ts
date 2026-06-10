import type { Role, Tier } from '@/constants';

export type BrandVoiceTone = 'professional' | 'friendly' | 'casual' | 'formal' | 'custom';

export interface BrandVoice {
  tone: BrandVoiceTone;
  description?: string;
  samples: [string, string, string];
  industry?: string;
  customerType?: string;
  // S16.01: Cache key for AI prompt memoization
  cacheKey?: string;
  lastUpdatedAt: string;
}

export interface WorkspaceRecord {
  workspaceId: string;
  name: string;
  ownerId: string;
  tier: Tier;
  slug?: string;
  logoUrl?: string;
  emailSignature?: string;
  followupDefaultTone?: 'formal' | 'friendly' | 'casual';
  followupDefaultLength?: 'short' | 'medium' | 'long';
  brandVoice?: BrandVoice;
  defaultProposalTerms?: string;
  suspendedAt?: string;
  suspendedBy?: string;
  suspendReason?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface MembershipRecord {
  workspaceId: string;
  userId: string;
  role: Role;
  createdAt: string;
}

export interface SubscriptionRecord {
  workspaceId: string;
  tier: Tier;
  status: 'active' | 'cancelled' | 'past_due';
  createdAt: string;
  updatedAt?: string;
}

export interface InviteRecord {
  inviteId: string;
  workspaceId: string;
  email: string;
  role: Role;
  invitedBy: string;
  tokenHash: string;
  status: 'pending' | 'accepted' | 'expired' | 'cancelled';
  createdAt: string;
  expiresAt: number; // Unix seconds (TTL)
  acceptedAt?: string;
  acceptedByUserId?: string;
}

export interface WorkspaceWithRole {
  workspaceId: string;
  name: string;
  role: Role;
  tier: Tier;
}
