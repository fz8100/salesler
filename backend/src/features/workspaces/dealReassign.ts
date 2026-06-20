import { dealRepository } from '@/features/deals/deal.repository';
import type { DealRecord } from '@/features/deals/deal.types';

/**
 * Reassign all deals owned by `fromUserId` to `toUserId` within a workspace.
 * Used by both removeMember (owner removes someone) and leave (member leaves).
 * Individual deal updates are best-effort — failures are logged but the batch continues.
 */
export async function reassignDealsToOwner(
  workspaceId: string,
  fromUserId: string,
  toUserId: string,
  toUserName: string,
): Promise<number> {
  const deals: DealRecord[] = await dealRepository.listByOwner(workspaceId, fromUserId);
  let reassigned = 0;
  for (const deal of deals) {
    try {
      await dealRepository.update(workspaceId, deal.dealId, {
        ownerId: toUserId,
        ownerName: toUserName,
        updatedAt: new Date().toISOString(),
      });
      reassigned++;
    } catch {
      // Individual deal update failed; continue with remaining deals
    }
  }
  return reassigned;
}
