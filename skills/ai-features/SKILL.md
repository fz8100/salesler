---
name: ai-features
description: Patterns for AI features using the Anthropic SDK — model selection (Haiku for classification, Sonnet for drafting), MANDATORY prompt caching, tier-based quotas, structured outputs with Zod, streaming via WebSocket, cost tracking. Use this skill whenever the user asks to build, fix, or modify ANY AI-powered feature — proposals, summaries, follow-ups, daily brief, classification, extraction, embeddings, voice memo transcription/summarization, or anything calling Anthropic. NEVER use LangChain/LlamaIndex/Vercel AI SDK — direct `@anthropic-ai/sdk` only. NEVER skip prompt caching on prompts >1024 tokens.
---

# AI Features (Anthropic SDK)

Direct `@anthropic-ai/sdk` only. No abstraction layers.

**Read `project-conventions`, `code-quality-standards`, and `building-backend` first.**

## Critical Reminders

- ✅ Use Anthropic SDK directly — NEVER LangChain/LlamaIndex/Vercel AI SDK
- ✅ Haiku 4.5 for classification, extraction, short summaries
- ✅ Sonnet 4.5 for drafting, complex reasoning, multi-step tasks
- ✅ MANDATORY prompt caching on any prompt >1024 tokens
- ✅ Tier-based monthly quotas, enforced server-side
- ✅ Structured JSON outputs via tool use + Zod validation
- ✅ Stream long generations over WebSocket
- ✅ Track tokens + cost per call in DDB
- ❌ NEVER expose `ANTHROPIC_API_KEY` to client
- ❌ NEVER cache prompts <1024 tokens (Anthropic refuses; wastes a request)
- ❌ NEVER use deprecated `claude-3-*` models (use `claude-haiku-4-5` and `claude-sonnet-4-5`)

## Client Setup

```typescript
// backend/src/lib/ai.ts
import Anthropic from '@anthropic-ai/sdk';
import { env } from './env';

export const anthropic = new Anthropic({
  apiKey: env.ANTHROPIC_API_KEY,
  maxRetries: 2,
});

export const MODELS = {
  HAIKU: 'claude-haiku-4-5',
  SONNET: 'claude-sonnet-4-5',
} as const;

// Pricing in cents per million tokens
export const PRICING = {
  [MODELS.HAIKU]: { input: 100, output: 500, cacheWrite: 125, cacheRead: 10 },
  [MODELS.SONNET]: { input: 300, output: 1500, cacheWrite: 375, cacheRead: 30 },
} as const;
```

## Model Selection

| Task | Model | Why |
|------|-------|-----|
| Email classification (job vs personal vs spam) | Haiku | Speed, cost |
| Extract entities from email | Haiku | Structured, fast |
| Short follow-up draft | Haiku | Cheap iterations |
| Voice memo summarization | Haiku | Cheap, frequent |
| Daily brief composition | Sonnet | Reasoning across signals |
| Proposal draft | Sonnet | Quality matters; user-facing |
| Multi-step analysis | Sonnet | Better at reasoning chains |
| Suggested next steps | Sonnet | Nuance |

When in doubt, prototype with Sonnet, measure quality, downgrade to Haiku if acceptable.

## Prompt Caching (MANDATORY on prompts >1024 tokens)

Mark the long, stable prefix as cacheable:

```typescript
// backend/src/features/proposals/proposal.service.ts
import { anthropic, MODELS } from '@/lib/ai';

async function generateProposal(input: ProposalInput) {
  const response = await anthropic.messages.create({
    model: MODELS.SONNET,
    max_tokens: 4096,
    system: [
      {
        type: 'text',
        text: PROPOSAL_SYSTEM_PROMPT,
        cache_control: { type: 'ephemeral' },
      },
    ],
    messages: [
      {
        role: 'user',
        content: [
          {
            type: 'text',
            text: WORKSPACE_BRAND_VOICE + '\n\n' + buildContext(input),
            cache_control: { type: 'ephemeral' },
          },
          {
            type: 'text',
            text: `Generate a proposal for: ${input.userInstructions}`,
          },
        ],
      },
    ],
  });
  
  return response;
}
```

5-min TTL. Re-using cached prefix within 5 min = 90% discount on input tokens. Track `cache_creation_input_tokens` and `cache_read_input_tokens` in usage logging.

### What to cache

- ✅ System prompts (always)
- ✅ Workspace-specific context (brand voice, past examples) — reused per workspace
- ✅ Long reference docs (proposal template library) — reused often
- ❌ Per-call dynamic content (user input, recent emails) — changes every call

## Structured Outputs (Tool Use)

For anything where you need parseable JSON, use tool use + Zod:

```typescript
import { z } from 'zod';

const EmailClassificationSchema = z.object({
  is_sales_related: z.boolean(),
  category: z.enum(['lead', 'reply', 'meeting', 'proposal', 'invoice', 'other']),
  confidence: z.number().min(0).max(1),
  reasoning: z.string(),
});

type EmailClassification = z.infer<typeof EmailClassificationSchema>;

async function classifyEmail(emailContent: string): Promise<EmailClassification> {
  const response = await anthropic.messages.create({
    model: MODELS.HAIKU,
    max_tokens: 512,
    tools: [{
      name: 'classify_email',
      description: 'Classify the email',
      input_schema: {
        type: 'object',
        properties: {
          is_sales_related: { type: 'boolean' },
          category: { type: 'string', enum: ['lead', 'reply', 'meeting', 'proposal', 'invoice', 'other'] },
          confidence: { type: 'number', minimum: 0, maximum: 1 },
          reasoning: { type: 'string' },
        },
        required: ['is_sales_related', 'category', 'confidence', 'reasoning'],
      },
    }],
    tool_choice: { type: 'tool', name: 'classify_email' },
    messages: [{ role: 'user', content: `Classify this email:\n\n${emailContent}` }],
  });
  
  const toolUse = response.content.find(b => b.type === 'tool_use');
  if (!toolUse || toolUse.type !== 'tool_use') {
    throw new Error('No tool use in response');
  }
  
  return EmailClassificationSchema.parse(toolUse.input);
}
```

## Tier-Based Quotas

| Tier | Proposals/mo | Follow-ups/mo | Voice memos/mo | Brief refreshes/day |
|------|--------------|---------------|-----------------|---------------------|
| Free | 0 (no AI drafting) | 0 | 0 | 1 |
| Solo | 25 | 50 | 30 | 3 |
| Pro | 100 | 200 | 120 | 10 |
| Team | unlimited | unlimited | unlimited | unlimited |

Enforced in `ai-worker` Lambda before every call:

```typescript
// backend/src/features/ai/quota.service.ts
import { ddb, TABLE } from '@/lib/ddb';
import { TierLimitError } from '@/lib/errors';
import { UpdateCommand } from '@aws-sdk/lib-dynamodb';

const LIMITS: Record<Tier, Record<string, number>> = {
  free: { proposal: 0, follow_up: 0, voice: 0 },
  solo: { proposal: 25, follow_up: 50, voice: 30 },
  pro:  { proposal: 100, follow_up: 200, voice: 120 },
  team: { proposal: Infinity, follow_up: Infinity, voice: Infinity },
};

export async function checkAndIncrementQuota(workspaceId: string, tier: Tier, feature: string): Promise<void> {
  const limit = LIMITS[tier][feature] ?? 0;
  if (limit === Infinity) return;
  if (limit === 0) throw new TierLimitError(`${feature} not available on ${tier} tier`);
  
  const yearMonth = new Date().toISOString().slice(0, 7);
  
  const result = await ddb.send(new UpdateCommand({
    TableName: TABLE,
    Key: { PK: `WS#${workspaceId}`, SK: `AI_USAGE#${yearMonth}` },
    UpdateExpression: 'ADD #f :one',
    ExpressionAttributeNames: { '#f': feature },
    ExpressionAttributeValues: { ':one': 1 },
    ConditionExpression: 'attribute_not_exists(#f) OR #f < :limit',
    ExpressionAttributeValues: { ':one': 1, ':limit': limit },
    ReturnValues: 'ALL_NEW',
  })).catch(err => {
    if ((err as Error).name === 'ConditionalCheckFailedException') {
      throw new TierLimitError(`Monthly ${feature} limit reached (${limit})`);
    }
    throw err;
  });
}
```

## Cost & Token Tracking

After each call, record usage:

```typescript
// backend/src/features/ai/usage.service.ts
import { logger } from '@/lib/logger';
import { ddb, TABLE } from '@/lib/ddb';
import { PRICING } from '@/lib/ai';
import { UpdateCommand } from '@aws-sdk/lib-dynamodb';

export async function recordUsage(opts: {
  workspaceId: string;
  userId: string;
  feature: string;
  model: keyof typeof PRICING;
  usage: {
    input_tokens: number;
    output_tokens: number;
    cache_creation_input_tokens?: number;
    cache_read_input_tokens?: number;
  };
}): Promise<void> {
  const pricing = PRICING[opts.model];
  const cost = 
    (opts.usage.input_tokens * pricing.input / 1_000_000) +
    (opts.usage.output_tokens * pricing.output / 1_000_000) +
    ((opts.usage.cache_creation_input_tokens ?? 0) * pricing.cacheWrite / 1_000_000) +
    ((opts.usage.cache_read_input_tokens ?? 0) * pricing.cacheRead / 1_000_000);
  
  const yearMonth = new Date().toISOString().slice(0, 7);
  
  await ddb.send(new UpdateCommand({
    TableName: TABLE,
    Key: { PK: `WS#${opts.workspaceId}`, SK: `AI_COST#${yearMonth}` },
    UpdateExpression: 'ADD totalCostCents :c, totalInputTokens :i, totalOutputTokens :o',
    ExpressionAttributeValues: {
      ':c': Math.round(cost),
      ':i': opts.usage.input_tokens,
      ':o': opts.usage.output_tokens,
    },
  }));
  
  logger.info('AI call', {
    feature: opts.feature,
    model: opts.model,
    workspaceId: opts.workspaceId,
    inputTokens: opts.usage.input_tokens,
    outputTokens: opts.usage.output_tokens,
    cacheReadTokens: opts.usage.cache_read_input_tokens,
    costCents: Math.round(cost),
  });
}
```

Logger masking auto-handles any sensitive fields if accidentally included.

## Streaming Over WebSocket

For Sonnet drafts that take >5s, stream via WebSocket so the user sees progress.

```typescript
// backend/src/lambdas/ai-worker/proposalGenerator.ts
import { anthropic, MODELS } from '@/lib/ai';
import { broadcaster } from '@/lib/broadcaster';

export async function generateProposalStream(opts: {
  workspaceId: string;
  proposalId: string;
  channel: string;
  prompt: PromptParts;
}): Promise<{ fullText: string; usage: Anthropic.Messages.Usage }> {
  let fullText = '';
  let usage: Anthropic.Messages.Usage | null = null;
  
  const stream = anthropic.messages.stream({
    model: MODELS.SONNET,
    max_tokens: 4096,
    system: opts.prompt.system,
    messages: opts.prompt.messages,
  });
  
  for await (const event of stream) {
    if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
      fullText += event.delta.text;
      await broadcaster.send(opts.channel, {
        type: 'proposal.streaming',
        proposalId: opts.proposalId,
        delta: event.delta.text,
      });
    }
    if (event.type === 'message_delta') {
      usage = event.usage as Anthropic.Messages.Usage;
    }
  }
  
  await broadcaster.send(opts.channel, {
    type: 'proposal.completed',
    proposalId: opts.proposalId,
    fullText,
  });
  
  return { fullText, usage: usage! };
}
```

See `realtime-features` for the broadcaster pattern.

## Prompts: Storage and Versioning

Store prompts in code, NOT DDB. Versioned in git. Constants in feature folder:

```typescript
// backend/src/features/proposals/proposal.prompts.ts
export const PROPOSAL_SYSTEM_PROMPT = `
You are a B2B sales proposal writer. Output proposals in clean markdown.

Structure:
1. Brief greeting (1 line)
2. Problem statement (2-3 sentences)
3. Proposed solution (bulleted)
4. Pricing (clear)
5. Next steps (1-2 lines)

Tone: professional, confident, no fluff.
No "leverage", "synergy", "robust", "cutting-edge", "best-in-class".
No "I hope this finds you well".
`.trim();

export const PROPOSAL_VERSION = 'v3-2026-05';
```

Log the version in usage tracking — when you change prompts, you can compare outcomes by version.

## Async via EventBridge

AI calls live in `ai-worker` Lambda, triggered by EventBridge. The `api` Lambda enqueues:

```typescript
// In api Lambda (e.g., proposal controller)
await publishEvent('proposal.generate_requested', {
  workspaceId, userId, proposalId, dealId, instructions,
});
return ok(res, { proposalId, status: 'generating' });
```

```typescript
// In ai-worker Lambda
export const handler: EventBridgeHandler<string, ProposalGenerateRequested, void> = async (event) => {
  const { workspaceId, userId, proposalId } = event.detail;
  
  try {
    await checkAndIncrementQuota(workspaceId, getTier(workspaceId), 'proposal');
    const result = await generateProposalStream({ /* ... */ });
    await proposalRepository.setGeneratedContent(proposalId, result.fullText);
    await recordUsage({ /* ... */ });
  } catch (err) {
    logger.error('Proposal generation failed', err, { proposalId });
    await proposalRepository.setError(proposalId, (err as Error).message);
    await broadcaster.send(`user:${userId}`, { type: 'proposal.failed', proposalId });
  }
};
```

## Banned AI Clichés

Strip from prompts AND outputs (lint in tests):

`leverage`, `synergy`, `robust`, `cutting-edge`, `best-in-class`, `seamless`, `revolutionary`, `delve`, `tapestry`, `landscape`, `paradigm shift`, `bandwidth`, `circle back`, `take this offline`, `move the needle`, `boil the ocean`, `low-hanging fruit`, `at the end of the day`.

Build a checker:
```typescript
const BANNED = ['leverage', 'synergy', /* ... */];
export function checkClichés(text: string): string[] {
  const lower = text.toLowerCase();
  return BANNED.filter(w => lower.includes(w));
}
```

Run on AI outputs in dev; warn in logs.

## Common Patterns

### Voice Memo → Action Items

```typescript
// 1. Deepgram transcription (separate, fast)
const transcript = await deepgramService.transcribe(audioBuffer);

// 2. Anthropic summarization + action extraction
const result = await anthropic.messages.create({
  model: MODELS.HAIKU,
  max_tokens: 1024,
  system: VOICE_MEMO_SYSTEM_PROMPT,
  messages: [{ role: 'user', content: `Transcript:\n\n${transcript}` }],
  tools: [VOICE_MEMO_TOOL],
  tool_choice: { type: 'tool', name: 'extract_action_items' },
});

// 3. Save + show to user
```

### Daily Brief

```typescript
// 1. Gather signals (deals, emails, calendar) — code, not AI
const signals = await gatherSignals(workspaceId, userId);

// 2. Sonnet composes the brief
const brief = await anthropic.messages.create({
  model: MODELS.SONNET,
  max_tokens: 2048,
  system: [{ type: 'text', text: DAILY_BRIEF_SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } }],
  messages: [{ role: 'user', content: formatSignals(signals) }],
});

// 3. Save + email
```

### Email Reply Suggestion

```typescript
// Haiku — fast, contextual
const suggestion = await anthropic.messages.create({
  model: MODELS.HAIKU,
  max_tokens: 512,
  system: REPLY_SUGGESTION_SYSTEM_PROMPT,
  messages: [{
    role: 'user',
    content: `Email thread:\n${thread}\n\nDeal context:\n${deal}\n\nDraft a brief reply.`,
  }],
});
```

## Common Drift Points

- **Not caching system prompts** — burning input tokens on every call
- **Using Sonnet for classification** — Haiku is 10x cheaper and good enough
- **Storing prompts in DDB** — code them; version with git
- **Returning AI output without quota check** — must check + increment atomically
- **Skipping Zod validation on tool use** — Anthropic can hallucinate schema breaks
- **Streaming over HTTP** — won't work cleanly on Lambda; use WebSocket
- **AI calls from `api` Lambda** — should be in `ai-worker` (longer timeout, more memory)
- **Logging full prompts/responses** — let logger handle; mask sensitive context
- **No retry on 529 / 5xx** — wrap in `withRetry`
- **Hardcoded API key** — env var via GH Actions
