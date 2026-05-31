import { workspaceRepository } from './workspace.repository';
import { buildBrandVoiceBlock, shouldCacheBrandVoice } from './brandVoice.service';
import type { BrandVoice } from './workspace.types';

interface SystemBlock {
  type: 'text';
  text: string;
  cache_control?: { type: 'ephemeral' };
}

/**
 * Fetches brand voice for a workspace and returns system prompt blocks.
 * If brand voice is configured, returns an additional block to append
 * to the system array in Anthropic API calls.
 */
export async function getBrandVoiceSystemBlock(
  workspaceId: string,
): Promise<SystemBlock | null> {
  const workspace = await workspaceRepository.getById(workspaceId);
  const voice = workspace?.brandVoice;

  if (!voice) return null;

  const block = buildBrandVoiceBlock(voice);
  if (!block) return null;

  return {
    type: 'text',
    text: block,
    ...(shouldCacheBrandVoice(voice) ? { cache_control: { type: 'ephemeral' } } : {}),
  };
}

/**
 * Builds a brand voice system block from an already-loaded BrandVoice object.
 * Use this when you already have the workspace data loaded.
 */
export function buildBrandVoiceSystemBlock(
  voice: BrandVoice | undefined,
): SystemBlock | null {
  if (!voice) return null;

  const block = buildBrandVoiceBlock(voice);
  if (!block) return null;

  return {
    type: 'text',
    text: block,
    ...(shouldCacheBrandVoice(voice) ? { cache_control: { type: 'ephemeral' } } : {}),
  };
}
