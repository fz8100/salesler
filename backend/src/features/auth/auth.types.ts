export interface AuthContext {
  userId: string;
  workspaceId: string;
  role: 'owner' | 'member';
  tier: 'free' | 'solo' | 'pro' | 'team';
  sessionId: string;
  isSuperAdmin: boolean;
}
