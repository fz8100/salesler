import { GetCommand } from '@aws-sdk/lib-dynamodb';
import { anthropic, MODELS } from '@/lib/ai';
import { ddb, TABLE } from '@/lib/ddb';
import { logger } from '@/lib/logger';
import { publishRealtimeEvent } from '@/lib/eventbridge';
import { REALTIME_EVENTS } from '@/constants/realtimeEvents';
import { recordUsage } from './usage.service';
import { PROPOSAL_PROMPT_VERSION, getTemplateSystemPrompt } from './proposal.prompts';
import { getBrandVoiceSystemBlock } from '@/features/workspaces/brandVoice.helper';
import { proposalRepository } from '@/features/proposals/proposal.repository';
import { tryParseCompletedSections } from './proposalStream.helpers';
import type { ProposalSection, ProposalSectionType, ProposalContentBlock } from '@/features/proposals/proposal.types';
import { TEMPLATE_SECTIONS } from '@/features/proposals/proposal.types';
import type { Tier } from '@/constants';

// ─── Tier Helper ───

async function getWorkspaceProfile(workspaceId: string): Promise<{ tier: Tier; defaultProposalTerms?: string }> {
  const result = await ddb.send(
    new GetCommand({
      TableName: TABLE,
      Key: { PK: `WS#${workspaceId}`, SK: 'PROFILE' },
      ProjectionExpression: 'tier, defaultProposalTerms',
    }),
  );
  const item = result.Item as { tier?: Tier; defaultProposalTerms?: string } | undefined;
  return { tier: item?.tier ?? 'free', defaultProposalTerms: item?.defaultProposalTerms };
}

// ─── Helper: broadcast progress event ───

function broadcastProgress(
  workspaceId: string,
  proposalId: string,
  percent: number,
  message?: string,
): void {
  publishRealtimeEvent([`workspace:${workspaceId}`], {
    type: REALTIME_EVENTS.PROPOSAL_GENERATION_PROGRESS,
    proposalId,
    percent,
    message: message ?? `Generating proposal... ${String(percent)}%`,
  }).catch((err: unknown) => { logger.warn('Failed to broadcast progress', { err, proposalId, percent }); });
}

function buildPricingDescription(pricing: {
  mode: string;
  totalCents: number;
  hourlyRateCents?: number;
  estimatedHours?: number;
  lineItems: Array<{ description: string; quantity: number; unitPriceCents: number; totalCents: number }>;
  notes?: string;
}): string {
  if (pricing.mode === 'fixed') {
    return `Fixed price: $${(pricing.totalCents / 100).toFixed(2)}`;
  }
  if (pricing.mode === 'hourly') {
    const rate = pricing.hourlyRateCents ? `$${(pricing.hourlyRateCents / 100).toFixed(2)}/hr` : 'TBD';
    const hours = pricing.estimatedHours ? `${String(pricing.estimatedHours)} estimated hours` : '';
    return `Hourly rate: ${rate}${hours ? ', ' + hours : ''}. Total: $${(pricing.totalCents / 100).toFixed(2)}`;
  }
  const lines = pricing.lineItems.map(
    (li) => `- ${li.description}: ${String(li.quantity)} × $${(li.unitPriceCents / 100).toFixed(2)} = $${(li.totalCents / 100).toFixed(2)}`,
  );
  return `Itemized pricing:\n${lines.join('\n')}\nTotal: $${(pricing.totalCents / 100).toFixed(2)}`;
}

// ─── Main Service ───

export const proposalGenerationService = {
  /**
   * generateProposal — called by the ai-worker Lambda after an EventBridge event.
   * Uses streaming to progressively emit sections via WebSocket as they complete.
   */
  async generateProposal(workspaceId: string, proposalId: string): Promise<void> {
    logger.info('Starting proposal generation', { workspaceId, proposalId });

    const wsProfile = await getWorkspaceProfile(workspaceId);
    const tier = wsProfile.tier;
    const model = tier === 'free' ? MODELS.HAIKU : MODELS.SONNET;

    const proposal = await proposalRepository.getById(workspaceId, proposalId);
    if (!proposal) {
      logger.warn('Proposal not found for generation', { workspaceId, proposalId });
      return;
    }

    broadcastProgress(workspaceId, proposalId, 10, 'Building your proposal...');

    try {
      const templateSections = TEMPLATE_SECTIONS[proposal.template] ?? TEMPLATE_SECTIONS.service;
      const totalExpected = templateSections.length;

      const userPrompt = [
        `PROPOSAL DETAILS`,
        `Title: ${proposal.title}`,
        `Template type: ${proposal.template}`,
        `Tone: ${proposal.tone}`,
        ``,
        proposal.contactName ? `Client name: ${proposal.contactName}` : null,
        proposal.contactEmail ? `Client email: ${proposal.contactEmail}` : null,
        proposal.dealName ? `Deal/Project name: ${proposal.dealName}` : null,
        ``,
        `BRIEF:`,
        proposal.brief ?? '(No brief provided)',
        ``,
        `PRICING:`,
        buildPricingDescription(proposal.pricing),
        proposal.pricing.notes ? `Pricing notes: ${proposal.pricing.notes}` : null,
        ``,
        wsProfile.defaultProposalTerms ? `DEFAULT TERMS (use these for the terms section unless overridden):\n${wsProfile.defaultProposalTerms}` : null,
        ``,
        `Generate a complete ${proposal.template} proposal using the template-specific sections defined in your instructions.`,
        `Match the "${proposal.tone}" tone throughout.`,
      ].filter(Boolean).join('\n');

      const systemBlocks: { type: 'text'; text: string; cache_control?: { type: 'ephemeral' } }[] = [
        { type: 'text', text: getTemplateSystemPrompt(proposal.template), cache_control: { type: 'ephemeral' } },
      ];
      const brandVoiceBlock = await getBrandVoiceSystemBlock(workspaceId);
      if (brandVoiceBlock) systemBlocks.push(brandVoiceBlock);

      const blockSchema = {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Unique block identifier' },
          type: { type: 'string', enum: ['text', 'heading', 'chart/bar', 'chart/donut', 'chart/funnel', 'table', 'metric-grid', 'timeline', 'callout', 'comparison', 'pricing', 'terms'], description: 'Block type' },
          content: { type: 'string', description: 'Markdown content for text, heading, and callout blocks' },
          chartData: {
            type: 'object',
            properties: {
              labels: { type: 'array', items: { type: 'string' } },
              datasets: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, values: { type: 'array', items: { type: 'number' } }, color: { type: 'string' } } } },
              title: { type: 'string' },
              note: { type: 'string' },
            },
          },
          tableData: {
            type: 'object',
            properties: {
              headers: { type: 'array', items: { type: 'string' } },
              rows: { type: 'array', items: { type: 'array', items: { type: 'string' } } },
              caption: { type: 'string' },
            },
          },
          metrics: {
            type: 'array',
            items: { type: 'object', properties: { label: { type: 'string' }, value: { type: 'string' }, trend: { type: 'string' }, trendValue: { type: 'string' } } },
          },
          timelineItems: {
            type: 'array',
            items: { type: 'object', properties: { date: { type: 'string' }, title: { type: 'string' }, description: { type: 'string' } } },
          },
          calloutVariant: { type: 'string', enum: ['info', 'success', 'warning', 'highlight'] },
          comparisonColumns: {
            type: 'array',
            items: { type: 'object', properties: { heading: { type: 'string' }, items: { type: 'array', items: { type: 'string' } } } },
          },
          layout: { type: 'string', enum: ['full', 'two-column', 'centered'] },
        },
        required: ['id', 'type'],
      };

      const toolSchema = {
        type: 'object' as const,
        properties: {
          sections: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string', description: 'Unique section id matching the type' },
                type: { type: 'string', enum: templateSections as string[], description: 'Section type' },
                title: { type: 'string', description: 'Section heading' },
                content: { type: 'string', description: 'Section content in markdown format (legacy — prefer blocks)' },
                blocks: { type: 'array', items: blockSchema, description: 'Rich content blocks for this section' },
                order: { type: 'number', description: 'Display order, starting at 1' },
              },
              required: ['id', 'type', 'title', 'order'],
            },
            minItems: totalExpected,
            maxItems: totalExpected,
          },
        },
        required: ['sections'],
      };

      // Stream the response to detect sections as they complete
      const stream = anthropic.messages.stream({
        model,
        max_tokens: 8192,
        system: systemBlocks,
        tools: [{ name: 'generate_proposal', description: 'Generate a structured sales proposal.', input_schema: toolSchema }],
        tool_choice: { type: 'tool', name: 'generate_proposal' },
        messages: [{ role: 'user', content: userPrompt }],
      });

      let accumulated = '';
      let parsedCount = 0;
      const allSections: ProposalSection[] = [];

      stream.on('inputJson', (delta: string) => {
        accumulated += delta;

        const newSections = tryParseCompletedSections(accumulated, parsedCount);
        for (const raw of newSections) {
          parsedCount++;
          const section: ProposalSection = {
            id: raw.id,
            type: raw.type as ProposalSectionType,
            title: raw.title,
            content: raw.content ?? '',
            blocks: raw.blocks as ProposalContentBlock[] | undefined,
            order: raw.order,
          };
          allSections.push(section);

          // Persist section atomically
          proposalRepository.appendSection(workspaceId, proposal.SK, section).catch((err: unknown) => { logger.warn('Failed to append section', { err, proposalId, sectionId: section.id }); });

          // Broadcast streaming event
          const percent = Math.round((parsedCount / totalExpected) * 80) + 15;
          publishRealtimeEvent([`workspace:${workspaceId}`], {
            type: REALTIME_EVENTS.PROPOSAL_STREAMING,
            proposalId,
            section,
            sectionIndex: parsedCount - 1,
            totalExpected,
            percent,
          }).catch((err: unknown) => { logger.warn('Failed to broadcast streaming event', { err, proposalId }); });
        }
      });

      // Wait for stream to complete
      const finalMessage = await stream.finalMessage();

      // Apply free tier watermark
      if (tier === 'free' && allSections.length > 0) {
        const cover = allSections.find(s => s.type === 'cover' || s.type === 'executive_summary');
        if (cover) {
          cover.content += '\n\n---\n*Generated with Salesler Free Plan*';
        }
      }

      // Compute cost
      const usage = finalMessage.usage as {
        input_tokens: number;
        output_tokens: number;
        cache_creation_input_tokens?: number;
        cache_read_input_tokens?: number;
      };

      const aiCostCents = Math.ceil(
        (usage.input_tokens * 300) / 1_000_000 +
        (usage.output_tokens * 1500) / 1_000_000 +
        ((usage.cache_creation_input_tokens ?? 0) * 375) / 1_000_000 +
        ((usage.cache_read_input_tokens ?? 0) * 30) / 1_000_000,
      );

      const now = new Date().toISOString();

      // Final save: write all sections (authoritative) and mark as draft
      await proposalRepository.update(workspaceId, proposal.SK, {
        sections: allSections,
        status: 'draft',
        aiModel: model,
        aiCostCents,
        updatedAt: now,
      });

      recordUsage({
        workspaceId,
        feature: 'proposal_generation',
        model,
        usage: {
          input_tokens: usage.input_tokens,
          output_tokens: usage.output_tokens,
          cache_creation_input_tokens: usage.cache_creation_input_tokens,
          cache_read_input_tokens: usage.cache_read_input_tokens,
        },
      }).catch((err: unknown) => { logger.warn('Failed to record AI usage', { err, proposalId }); });

      publishRealtimeEvent([`workspace:${workspaceId}`], {
        type: REALTIME_EVENTS.PROPOSAL_GENERATION_COMPLETE,
        proposalId,
        percent: 100,
        message: 'Proposal ready',
        promptVersion: PROPOSAL_PROMPT_VERSION,
      }).catch((err: unknown) => { logger.warn('Failed to broadcast generation complete', { err, proposalId }); });

      logger.info('Proposal generation complete', {
        workspaceId, proposalId, sectionCount: allSections.length, aiCostCents,
      });
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      logger.error('Proposal generation failed', err, { workspaceId, proposalId });

      await proposalRepository
        .update(workspaceId, proposal.SK, {
          status: 'draft',
          generationError: errorMessage,
          updatedAt: new Date().toISOString(),
        })
        .catch((updateErr: unknown) => {
          logger.warn('Failed to update proposal error state', { updateErr, proposalId });
        });

      publishRealtimeEvent([`workspace:${workspaceId}`], {
        type: REALTIME_EVENTS.PROPOSAL_GENERATION_FAILED,
        proposalId,
        error: errorMessage,
      }).catch((e: unknown) => {
        logger.warn('Failed to broadcast generation failure', { e, proposalId });
      });

      throw err;
    }
  },
};
