export interface ApiKeyRecord {
  keyId: string;
  workspaceId: string;
  name: string;
  tokenHash: string;
  prefix: string; // first 14 chars for display: "apikey_a3f2..."
  scopes: string[];
  createdBy: string;
  tier: string; // snapshot of workspace tier at creation
  lastUsedAt?: string;
  revokedAt?: string;
  createdAt: string;
  updatedAt: string;
  expiresAt?: number; // Unix seconds TTL (optional)
}

/** Hash lookup record (PK-based, no GSI needed) */
export interface ApiKeyHashRecord {
  keyId: string;
  workspaceId: string;
}
