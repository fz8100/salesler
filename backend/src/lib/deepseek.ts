import OpenAI from 'openai';
import { env } from './env';
import { anthropic, MODELS, PRICING } from './ai';
import { logger } from './logger';

type ModelKey = keyof typeof PRICING;

// OpenAI-compatible client pointed at DeepSeek
export const deepseek = new OpenAI({
  apiKey: env.DEEPSEEK_API_KEY,
  baseURL: 'https://api.deepseek.com/v1',
  maxRetries: 2,
});

/** Convert Anthropic-format tool schemas to OpenAI/DeepSeek format */
export function toOpenAITools(tools: Array<{
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
}>): Array<{
  type: 'function';
  function: { name: string; description: string; parameters: Record<string, unknown> };
}> {
  return tools.map((t) => ({
    type: 'function' as const,
    function: {
      name: t.name,
      description: t.description,
      parameters: t.input_schema,
    },
  }));
}

/** Extract tool call result from OpenAI/DeepSeek response */
export function extractToolCall(response: OpenAI.Chat.Completions.ChatCompletion): {
  name: string;
  input: Record<string, unknown>;
} {
  const toolCall = response.choices[0]?.message?.tool_calls?.[0];
  if (!toolCall || toolCall.type !== 'function') {
    throw new Error('No tool use in DeepSeek classification response');
  }
  return {
    name: toolCall.function.name,
    input: JSON.parse(toolCall.function.arguments) as Record<string, unknown>,
  };
}

/**
 * Try DeepSeek first, fall back to Claude Haiku on failure.
 * Returns the classification result + the model actually used + token usage.
 */
export async function classifyEmailWithFallback<T>(opts: {
  systemPrompt: string;
  userContent: string;
  tools: Array<{ name: string; description: string; input_schema: Record<string, unknown> }>;
  toolChoice: string;
  maxTokens?: number;
}): Promise<{
  result: T;
  usage: {
    input_tokens: number;
    output_tokens: number;
    cache_creation_input_tokens?: number;
    cache_read_input_tokens?: number;
  };
  model: ModelKey;
}> {
  const openAITools = toOpenAITools(opts.tools);

  // Try DeepSeek first
  try {
    const response = await deepseek.chat.completions.create({
      model: 'deepseek-chat',
      max_tokens: opts.maxTokens ?? 200,
      temperature: 0,
      messages: [
        { role: 'system', content: opts.systemPrompt },
        { role: 'user', content: opts.userContent },
      ],
      tools: openAITools,
      tool_choice: { type: 'function', function: { name: opts.toolChoice } },
    });

    const { input } = extractToolCall(response);
    return {
      result: input as T,
      usage: {
        input_tokens: response.usage?.prompt_tokens ?? 0,
        output_tokens: response.usage?.completion_tokens ?? 0,
        // DeepSeek doesn't support prompt caching
        cache_creation_input_tokens: 0,
        cache_read_input_tokens: 0,
      },
      model: MODELS.DEEPSEEK,
    };
  } catch (err: unknown) {
    logger.warn('DeepSeek classification failed, falling back to Claude Haiku', {
      err: (err as Error).message,
    });
  }

  // Fall back to Claude Haiku
  const response = await anthropic.messages.create({
    model: MODELS.HAIKU,
    max_tokens: opts.maxTokens ?? 200,
    system: [{ type: 'text', text: opts.systemPrompt, cache_control: { type: 'ephemeral' } }],
    tools: opts.tools.map((t) => ({
      name: t.name,
      description: t.description,
      input_schema: { ...t.input_schema, type: 'object' as const },
    })),
    tool_choice: { type: 'tool', name: opts.toolChoice },
    messages: [{ role: 'user', content: opts.userContent }],
  });

  const toolUse = response.content.find((b) => b.type === 'tool_use');
  if (!toolUse || toolUse.type !== 'tool_use') {
    throw new Error('No tool use in Haiku classification response (fallback)');
  }

  return {
    result: toolUse.input as T,
    usage: {
      input_tokens: response.usage.input_tokens,
      output_tokens: response.usage.output_tokens,
      cache_creation_input_tokens:
        'cache_creation_input_tokens' in response.usage
          ? (response.usage.cache_creation_input_tokens as number)
          : undefined,
      cache_read_input_tokens:
        'cache_read_input_tokens' in response.usage
          ? (response.usage.cache_read_input_tokens as number)
          : undefined,
    },
    model: MODELS.HAIKU,
  };
}
