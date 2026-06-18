import { createHash } from 'node:crypto';
import { anthropic, MODELS } from '@/lib/ai';
import { logger } from '@/lib/logger';
import { AuthorizationError } from '@/lib/errors';
import { recordUsage } from '@/features/ai/usage.service';
import { auditLog } from '@/features/audit/audit.service';
import { workspaceRepository } from './workspace.repository';
import { membershipRepository } from './membership.repository';
import type { AuthContext } from '@/features/auth/auth.types';
import type { BrandVoice } from './workspace.types';
import type { UpdateBrandVoiceInput, BrandVoicePreviewInput } from './brandVoice.schemas';

// S16.01: Deterministic cache key for AI prompt memoization
function computeCacheKey(bv: BrandVoice): string {
  const payload = JSON.stringify({ tone: bv.tone, description: bv.description, samples: bv.samples, industry: bv.industry, customerType: bv.customerType });
  return createHash('sha256').update(payload).digest('hex').slice(0, 16);
}

const DEFAULT_BRAND_VOICE: BrandVoice = {
  tone: 'professional',
  description: undefined,
  samples: ['', '', ''],
  industry: undefined,
  customerType: undefined,
  lastUpdatedAt: new Date().toISOString(),
};

export const brandVoiceService = {
  async get(ctx: AuthContext): Promise<BrandVoice> {
    const membership = await membershipRepository.get(ctx.workspaceId, ctx.userId);
    if (!membership) throw new AuthorizationError();

    const workspace = await workspaceRepository.getById(ctx.workspaceId);
    return workspace?.brandVoice ?? { ...DEFAULT_BRAND_VOICE };
  },

  async update(ctx: AuthContext, input: UpdateBrandVoiceInput): Promise<BrandVoice> {
    const membership = await membershipRepository.get(ctx.workspaceId, ctx.userId);
    if (!membership) throw new AuthorizationError();

    // S16.04: All workspace members can update brand voice (not owner-only)

    // Tier check: free users cannot edit brand voice
    if (ctx.tier === 'free') {
      throw new AuthorizationError('Brand voice editing requires Solo plan or higher');
    }

    const workspace = await workspaceRepository.getById(ctx.workspaceId);
    const current = workspace?.brandVoice ?? { ...DEFAULT_BRAND_VOICE };

    const updated: BrandVoice = {
      tone: input.tone ?? current.tone,
      description: input.description !== undefined ? input.description : current.description,
      samples: input.samples ?? current.samples,
      industry: input.industry !== undefined ? input.industry : current.industry,
      customerType: input.customerType !== undefined ? input.customerType : current.customerType,
      lastUpdatedAt: new Date().toISOString(),
    };
    // S16.01: Compute cache key for AI prompt memoization
    updated.cacheKey = computeCacheKey(updated);

    // If tone is 'custom' but no description, fall back to professional
    if (updated.tone === 'custom' && !updated.description) {
      updated.tone = 'professional';
    }

    await workspaceRepository.update(ctx.workspaceId, {
      brandVoice: updated,
      updatedAt: new Date().toISOString(),
    });

    auditLog(ctx, {
      eventType: 'workspace.brand_voice_updated',
      entityType: 'workspace',
      entityId: ctx.workspaceId,
      metadata: { tone: updated.tone },
    }).catch((err: unknown) => { logger.warn('Failed to write audit log', { err }); });

    logger.info('Brand voice updated', { workspaceId: ctx.workspaceId, userId: ctx.userId });
    return updated;
  },

  // S16.03: Streaming SSE preview (non-streaming fallback also supported)
  async preview(ctx: AuthContext, input: BrandVoicePreviewInput): Promise<string> {
    const membership = await membershipRepository.get(ctx.workspaceId, ctx.userId);
    if (!membership) throw new AuthorizationError();

    if (ctx.tier === 'free') {
      throw new AuthorizationError('Brand voice preview requires Solo plan or higher');
    }

    const { system, userPrompt } = await this._buildPreviewParams(ctx, input);

    const response = await anthropic.messages.create({
      model: MODELS.HAIKU,
      max_tokens: 300,
      temperature: 0.5,
      system,
      messages: [{ role: 'user', content: userPrompt }],
    });

    const preview = response.content
      .filter((b) => b.type === 'text')
      .map((b) => b.text)
      .join('');

    recordUsage({
      workspaceId: ctx.workspaceId,
      feature: 'brand_voice_preview',
      model: MODELS.HAIKU,
      usage: {
        input_tokens: response.usage.input_tokens,
        output_tokens: response.usage.output_tokens,
        cache_creation_input_tokens: (response.usage as { cache_creation_input_tokens?: number }).cache_creation_input_tokens,
        cache_read_input_tokens: (response.usage as { cache_read_input_tokens?: number }).cache_read_input_tokens,
      },
    }).catch((err: unknown) => { logger.warn('Failed to record brand voice preview usage', { err }); });

    return preview;
  },

  // S16.03: Return an AsyncIterable stream for SSE preview
  async *previewStream(ctx: AuthContext, input: BrandVoicePreviewInput): AsyncGenerator<string> {
    const membership = await membershipRepository.get(ctx.workspaceId, ctx.userId);
    if (!membership) throw new AuthorizationError();

    if (ctx.tier === 'free') {
      throw new AuthorizationError('Brand voice preview requires Solo plan or higher');
    }

    const { system, userPrompt } = await this._buildPreviewParams(ctx, input);

    const stream = anthropic.messages.stream({
      model: MODELS.HAIKU,
      max_tokens: 300,
      temperature: 0.5,
      system,
      messages: [{ role: 'user', content: userPrompt }],
    });

    for await (const event of stream) {
      if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
        yield event.delta.text;
      }
    }

    const finalMessage = await stream.finalMessage();
    recordUsage({
      workspaceId: ctx.workspaceId,
      feature: 'brand_voice_preview',
      model: MODELS.HAIKU,
      usage: {
        input_tokens: finalMessage.usage.input_tokens,
        output_tokens: finalMessage.usage.output_tokens,
      },
    }).catch((err: unknown) => { logger.warn('Failed to record brand voice preview usage', { err }); });
  },

  async _buildPreviewParams(ctx: AuthContext, input: BrandVoicePreviewInput) {
    const workspace = await workspaceRepository.getById(ctx.workspaceId);
    const voice = workspace?.brandVoice ?? { ...DEFAULT_BRAND_VOICE };
    const voiceContext = buildBrandVoiceBlock(voice);

    const contextPrompts: Record<string, string> = {
      email: 'Write a 3-sentence sample follow-up email to a prospect who attended a demo last week. Show how the brand voice sounds in practice.',
      proposal: 'Write a 3-sentence sample proposal introduction paragraph. Show how the brand voice sounds in practice.',
      reminder: 'Write a 2-sentence sample deal nudge/reminder. Show how the brand voice sounds in practice.',
    };

    return {
      system: [
        {
          type: 'text' as const,
          text: `You generate short writing samples that demonstrate a brand voice. Output ONLY the sample text, no labels or commentary.\n\n${voiceContext}`,
          cache_control: { type: 'ephemeral' as const },
        },
      ],
      userPrompt: contextPrompts[input.context] ?? contextPrompts.email,
    };
  },

  async reset(ctx: AuthContext): Promise<BrandVoice> {
    const membership = await membershipRepository.get(ctx.workspaceId, ctx.userId);
    if (!membership) throw new AuthorizationError();

    // S16.04: All workspace members can reset brand voice (not owner-only)

    if (ctx.tier === 'free') {
      throw new AuthorizationError('Brand voice editing requires Solo plan or higher');
    }

    const defaults: BrandVoice = {
      ...DEFAULT_BRAND_VOICE,
      lastUpdatedAt: new Date().toISOString(),
    };

    await workspaceRepository.update(ctx.workspaceId, {
      brandVoice: defaults,
      updatedAt: new Date().toISOString(),
    });

    auditLog(ctx, {
      eventType: 'workspace.brand_voice_updated',
      entityType: 'workspace',
      entityId: ctx.workspaceId,
      metadata: { action: 'reset' },
    }).catch((err: unknown) => { logger.warn('Failed to write audit log', { err }); });

    logger.info('Brand voice reset', { workspaceId: ctx.workspaceId, userId: ctx.userId });
    return defaults;
  },
};

/**
 * Builds the brand voice context block to inject into AI prompts.
 * Exported for use by proposal, followup, and brief generators.
 */
export function buildBrandVoiceBlock(voice: BrandVoice | undefined): string {
  if (!voice) return '';

  const lines: string[] = ['BRAND VOICE:', `- Tone: ${voice.tone}`];

  // Sanitize user content before injecting into AI prompts (strip HTML, limit length)
  const sanitize = (s: string, maxLen = 2000) =>
    s.replace(/<[^>]*>/g, '').slice(0, maxLen);

  if (voice.description) {
    lines.push(`- Description: ${sanitize(voice.description)}`);
  }
  if (voice.industry) {
    lines.push(`- Industry: ${sanitize(voice.industry, 200)}`);
  }
  if (voice.customerType) {
    lines.push(`- Target customer: ${sanitize(voice.customerType, 200)}`);
  }

  const filledSamples = voice.samples.filter((s) => s.trim().length > 0);
  if (filledSamples.length > 0) {
    lines.push('- Writing samples (mimic this style):');
    filledSamples.forEach((sample, i) => {
      lines.push(`  Sample ${i + 1}: "${sanitize(sample)}"`);
    });
  }

  return lines.join('\n');
}

/** Check if brand voice has enough content to warrant prompt caching */
export function shouldCacheBrandVoice(voice: BrandVoice | undefined): boolean {
  if (!voice) return false;
  const block = buildBrandVoiceBlock(voice);
  // Only cache if the block exceeds ~200 tokens (rough heuristic: 4 chars/token)
  return block.length > 800;
}
