import type { Tier } from '@/constants';

export interface AdminOverview {
  workspaces: {
    total: number;
    active: number;
    suspended: number;
    byTier: Record<Tier, number>;
  };
  users: {
    total: number;
    verified: number;
    unverified: number;
    lockedNow: number;
  };
  mrrEstimate: number;
  pendingIssues: AdminPendingIssue[];
  recentSignups: { date: string; count: number }[];
  recentActivity: AdminAuditEntry[];
}

export interface AdminPendingIssue {
  type: string;
  count: number;
  link: string;
}

export interface AdminAuditEntry {
  auditLogId: string;
  workspaceId: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  eventType: string;
  entityType?: string;
  entityId?: string;
  humanDescription?: string;
  timestamp: string;
  metadata?: Record<string, unknown>;
}

export interface AdminWorkspaceListItem {
  workspaceId: string;
  name: string;
  ownerEmail: string;
  tier: Tier;
  status: 'active' | 'suspended';
  memberCount: number;
  createdAt: string;
}

export interface AdminWorkspaceDetail {
  workspace: {
    workspaceId: string;
    name: string;
    tier: Tier;
    status: 'active' | 'suspended';
    suspendedAt?: string;
    suspendedBy?: string;
    suspendReason?: string;
    createdAt: string;
  };
  owner: { userId: string; email: string; name: string };
  members: AdminMemberItem[];
  recentAudit: AdminAuditEntry[];
}

export interface AdminMemberItem {
  userId: string;
  email: string;
  name: string;
  role: string;
  createdAt: string;
}

export interface AdminUserListItem {
  userId: string;
  name: string;
  email: string;
  emailVerified: boolean;
  isLocked: boolean;
  isSuperAdmin: boolean;
  workspaceCount: number;
  createdAt: string;
}

export interface AdminUserDetail {
  user: {
    userId: string;
    name: string;
    email: string;
    emailVerified: boolean;
    isLocked: boolean;
    isSuperAdmin: boolean;
    createdAt: string;
    lastWorkspaceId?: string;
  };
  workspaces: { workspaceId: string; name: string; role: string }[];
  loginHistory: AdminAuditEntry[];
  recentAudit: AdminAuditEntry[];
}

export interface AdminSystemInfo {
  superadmins: { userId: string; email: string }[];
  stage: string;
  gitSha: string;
}

export interface AdminHealthCheck {
  ddb: 'ok' | 'error';
  eventbridge: 'ok' | 'error';
  ses: 'ok' | 'error';
  anthropic: 'ok' | 'error';
}

export interface DailyAggregateRecord {
  date: string;
  signupsCount: number;
  activeWorkspaces: number;
  newWorkspaces: number;
  generatedAt: string;
  expiresAt: number;
}
