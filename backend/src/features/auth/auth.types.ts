import type { Role, Tier } from '@/constants';

export interface AuthContext {
  userId: string;
  workspaceId: string;
  role: Role;
  tier: Tier;
  sessionId: string;
  isSuperAdmin: boolean;
  scopes?: string[]; // present only for API key auth
  emailVerified?: boolean;
}

export interface UserRecord {
  userId: string;
  email: string;
  name: string;
  passwordHash: string;
  emailVerified: boolean;
  isSuperAdmin: boolean;
  lastWorkspaceId?: string;
  lockedUntil?: number;
  failedLoginAttempts?: number;
  failedLoginWindowStart?: number;
  verifyTokenHash?: string;
  verifyTokenExpiresAt?: number;
  resetTokenHash?: string;
  resetTokenExpiresAt?: number;
  onboardingStep: number; // 0-4, default 0
  onboardingCompletedAt?: string;
  timezone?: string; // IANA timezone string, default 'UTC'
  briefEnabled?: boolean; // default true
  briefHour?: number; // 0-23, default 6
  createdAt: string;
  updatedAt: string;
}

export interface SessionRecord {
  sessionId: string;
  userId: string;
  refreshTokenHash: string;
  ipAddress: string;
  userAgent: string;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: number; // Unix seconds (TTL)
  revokedAt?: string;
}

export interface LoginResult {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: PublicUser;
}

export interface RefreshResult {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: PublicUser;
}

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  workspaceId: string;
  role: Role;
  tier: Tier;
  isSuperAdmin: boolean;
  emailVerified: boolean;
  onboardingStep: number;
}
