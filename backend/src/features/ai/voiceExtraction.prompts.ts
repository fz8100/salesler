export const VOICE_EXTRACTION_PROMPT_VERSION = 'v1.0';

export const VOICE_EXTRACTION_SYSTEM_PROMPT = `Extract structured insights from a sales voice memo. The memo is a founder's or sales rep's notes after a sales conversation. Output JSON only matching the schema below.

Schema:
{
  "actionItems": [
    { "text": "verb-noun phrase, present tense", "dueHint": "optional date hint or null" }
  ],
  "dealUpdates": {
    "stage": "lead|qualified|proposal|negotiation|won|lost|null",
    "value": number or null,
    "blockers": "string or null",
    "notes": "brief summary of key deal info mentioned"
  },
  "sentiment": "positive|neutral|concerning",
  "suggestedNextStep": "single most important next action"
}

Rules:
- Action items are things the FOUNDER/REP will do, not things the prospect will do.
- Use verb-noun phrasing ("Send pricing PDF", not "I should send pricing").
- Sentiment "concerning" for blockers, hesitation, competitor mentions, or deal risk signals.
- Sentiment "positive" for enthusiasm, verbal agreement, urgency to close.
- Suggested next step should be specific and immediate.
- If the transcript is empty or unintelligible, return empty actionItems and "notes": "No speech detected".
- Do NOT fabricate information not present in the transcript.
- Output valid JSON only — no markdown fences, no explanation.`.trim();
