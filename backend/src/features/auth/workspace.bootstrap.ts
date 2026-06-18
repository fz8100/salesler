/**
 * Workspace bootstrap for signup flow.
 * Creates a default workspace, owner membership, and free subscription.
 * Delegates to the proper workspace repositories.
 */
import { ulid } from 'ulid';
import { workspaceRepository } from '@/features/workspaces/workspace.repository';
import { membershipRepository } from '@/features/workspaces/membership.repository';
import { subscriptionRepository } from '@/features/workspaces/subscription.repository';
import { stagesRepository } from '@/features/deals/stages.repository';
import { createDefaultTemplates } from '@/features/proposals/defaultTemplates';
import { logger } from '@/lib/logger';
import type { Role, Tier } from '@/constants';

interface WorkspaceInfo {
  workspaceId: string;
  role: Role;
  tier: Tier;
}

export async function bootstrapWorkspace(
  userId: string,
  userName: string,
): Promise<WorkspaceInfo> {
  const workspaceId = `ws_${ulid()}`;
  const now = new Date().toISOString();
  const role: Role = 'owner';
  const tier: Tier = 'free';

  await workspaceRepository.create({
    workspaceId,
    name: `${userName}'s Workspace`,
    ownerId: userId,
    tier,
    defaultProposalTerms: [
      '1. This proposal is valid for 30 days from the date of issue.',
      '2. Payment terms: 50% upon acceptance, 50% upon completion unless otherwise agreed.',
      '3. All intellectual property created during the engagement transfers to the client upon full payment.',
      '4. Either party may terminate with 14 days written notice.',
      '5. Confidential information shared during the engagement will be protected by both parties.',
    ].join('\n'),
    createdAt: now,
    updatedAt: now,
  });

  await membershipRepository.create({
    workspaceId,
    userId,
    role,
    createdAt: now,
  });

  await subscriptionRepository.create({
    workspaceId,
    tier,
    status: 'active',
    createdAt: now,
  });

  // Create default pipeline stages
  await stagesRepository.ensureDefaults(workspaceId);

  // Seed default proposal templates (fire-and-forget — don't block bootstrap)
  createDefaultTemplates(workspaceId, userId).catch((err: unknown) => { logger.warn('Failed to seed default templates', { workspaceId, err }); });

  return { workspaceId, role, tier };
}

export async function getWorkspaceInfoForUser(
  userId: string,
  lastWorkspaceId?: string,
): Promise<WorkspaceInfo | null> {
  if (lastWorkspaceId) {
    const membership = await membershipRepository.get(lastWorkspaceId, userId);
    if (membership) {
      const sub = await subscriptionRepository.get(lastWorkspaceId);
      return {
        workspaceId: lastWorkspaceId,
        role: membership.role,
        tier: sub?.tier ?? 'free',
      };
    }
  }

  // Fallback: find first workspace for user
  const memberships = await membershipRepository.listByUser(userId);
  if (memberships.length === 0) return null;

  const wsId = memberships[0].workspaceId;
  const membership = await membershipRepository.get(wsId, userId);
  const sub = await subscriptionRepository.get(wsId);

  return {
    workspaceId: wsId,
    role: membership?.role ?? 'member',
    tier: sub?.tier ?? 'free',
  };
}
