import { z } from 'zod';
import { anthropic, MODELS } from '@/lib/ai';
import { logger } from '@/lib/logger';
import { recordUsage } from '@/features/ai/usage.service';
import type { CalendarEventRecord, ClassificationResult } from './calendar.types';

const SYSTEM_PROMPT = `You classify calendar events as sales-relevant and match them to deals.

You will receive a batch of calendar events with attendee information, and a list of active deals with their associated contact emails.

For each event, determine:
1. Whether it is sales-relevant (meeting with a prospect/client, demo, proposal review, negotiation call, etc.)
2. Which deal it should be linked to, based on attendee email matching contact emails on deals
3. Your confidence score (0.0 to 1.0)

Rules:
- Internal-only meetings (no external attendees) are NOT sales-relevant
- Recurring 1:1s with teammates are NOT sales-relevant
- Events with external attendees whose emails match contacts on open deals are likely sales-relevant
- If multiple deals match, pick the most likely one based on context
- If no deal matches but the event looks sales-relevant, set suggestedDealId to null`;

const EventClassificationSchema = z.object({
  results: z.array(
    z.object({
      eventId: z.string(),
      isSalesRelevant: z.boolean(),
      confidence: z.number().min(0).max(1),
      suggestedDealId: z.string().nullable(),
      reason: z.string(),
    }),
  ),
});

interface EventForClassification {
  event: CalendarEventRecord;
  matchingDeals: { dealId: string; name: string; contactEmail?: string }[];
}

export async function classifyEvents(
  workspaceId: string,
  items: EventForClassification[],
): Promise<Map<string, ClassificationResult>> {
  if (items.length === 0) return new Map();

  const eventsPayload = items.map((item) => ({
    eventId: item.event.eventId,
    title: item.event.title,
    description: item.event.description?.slice(0, 500),
    attendees: item.event.attendees.map((a) => ({
      email: a.email,
      name: a.displayName,
    })),
    matchingDeals: item.matchingDeals,
  }));

  const userContent = JSON.stringify(eventsPayload);

  const response = await anthropic.messages.create({
    model: MODELS.HAIKU,
    max_tokens: 200 * items.length,
    temperature: 0.2,
    system: [
      {
        type: 'text' as const,
        text: SYSTEM_PROMPT,
        cache_control: { type: 'ephemeral' as const },
      },
    ],
    tools: [
      {
        name: 'classify_events',
        description: 'Classify calendar events as sales-relevant and match to deals',
        input_schema: {
          type: 'object' as const,
          properties: {
            results: {
              type: 'array' as const,
              items: {
                type: 'object' as const,
                properties: {
                  eventId: { type: 'string' as const },
                  isSalesRelevant: { type: 'boolean' as const },
                  confidence: { type: 'number' as const, description: '0.0 to 1.0' },
                  suggestedDealId: {
                    type: ['string', 'null'] as unknown as 'string',

                    description: 'Deal ID to link to, or null',
                  },
                  reason: { type: 'string' as const, description: 'Brief reason' },
                },
                required: ['eventId', 'isSalesRelevant', 'confidence', 'suggestedDealId', 'reason'],
              },
            },
          },
          required: ['results'],
        },
      },
    ],
    tool_choice: { type: 'tool', name: 'classify_events' },
    messages: [{ role: 'user', content: userContent }],
  });

  const toolUse = response.content.find((b) => b.type === 'tool_use');
  if (!toolUse || toolUse.type !== 'tool_use') {
    logger.warn('No tool use in calendar classification response', { workspaceId });
    return new Map();
  }

  const parsed = EventClassificationSchema.safeParse(toolUse.input);
  if (!parsed.success) {
    logger.warn('Calendar classification parse failed', {
      workspaceId,
      error: parsed.error.message,
    });
    return new Map();
  }

  const usage = response.usage;
  recordUsage({
    workspaceId,
    feature: 'calendar_classification',
    model: MODELS.HAIKU,
    usage: {
      input_tokens: usage.input_tokens,
      output_tokens: usage.output_tokens,
      cache_creation_input_tokens:
        'cache_creation_input_tokens' in usage
          ? (usage.cache_creation_input_tokens as number)
          : undefined,
      cache_read_input_tokens:
        'cache_read_input_tokens' in usage
          ? (usage.cache_read_input_tokens as number)
          : undefined,
    },
  }).catch((err: unknown) => { logger.warn('Failed to record AI usage', {}, err); });

  const resultMap = new Map<string, ClassificationResult>();
  for (const r of parsed.data.results) {
    resultMap.set(r.eventId, {
      isSalesRelevant: r.isSalesRelevant,
      confidence: r.confidence,
      suggestedDealId: r.suggestedDealId,
      reason: r.reason,
    });
  }

  return resultMap;
}
