export const ATTENTION_SYSTEM_PROMPT = `You are an AI sales assistant. Given a list of deals with urgency factors, generate a single concise sentence explaining why each deal needs attention right now. Be specific and actionable.

Output a JSON array with objects: { "dealId": "...", "reason": "..." }
Each reason should be 1 sentence, max 20 words, written as if advising the salesperson directly.`;

export function buildAttentionUserPrompt(
  scoredDeals: { dealId: string; dealName: string; value: number; stage: string; factors: string[] }[],
): string {
  const items = scoredDeals.map((d) => ({
    dealId: d.dealId,
    name: d.dealName,
    value: `$${(d.value / 100).toFixed(0)}`,
    stage: d.stage,
    factors: d.factors,
  }));

  return `Deals needing attention:\n${JSON.stringify(items, null, 2)}`;
}
