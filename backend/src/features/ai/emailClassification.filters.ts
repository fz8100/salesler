import {
  SKIP_SENDER_PATTERNS,
  PERSONAL_DOMAINS,
} from './classification.prompts';

// Max emails per API call — keeps total input tokens reasonable
export const CLASSIFICATION_BATCH_SIZE = 10;

// Body truncation: 500 chars is sufficient for sales/not-sales classification.
// Subject + sender carry most of the signal; the first paragraph of body
// resolves ambiguous cases. Deal extraction uses its own 2000-char limit.
export const CLASSIFICATION_BODY_LIMIT = 500;

export function extractFromEmail(from: string): string {
  // M-45: Strip angle brackets before splitting on '@'.
  // The `from` field may be "Name <email@example.com>" — extract just the email part.
  return from.includes('<')
    ? (from.match(/<([^>]+)>/)?.[1] ?? from)
    : from;
}

export function shouldSkipClassification(
  from: string,
  fromDomain: string,
  userDomain: string,
): { skip: boolean; reason: string } {
  // Skip internal emails (same company domain), but not personal
  // domains like gmail.com where different users aren't coworkers
  if (fromDomain === userDomain && !PERSONAL_DOMAINS.has(fromDomain)) {
    return { skip: true, reason: 'internal_email' };
  }

  // Skip known no-reply patterns
  for (const pattern of SKIP_SENDER_PATTERNS) {
    if (pattern.test(from)) {
      return { skip: true, reason: 'skip_pattern' };
    }
  }

  return { skip: false, reason: '' };
}

export function formatEmailForClassification(
  input: { from: string; fromName?: string; subject: string; bodyText?: string },
): string {
  const bodyTruncated = (input.bodyText ?? '').slice(0, CLASSIFICATION_BODY_LIMIT);
  return [
    `From: ${input.from}${input.fromName ? ` (${input.fromName})` : ''}`,
    `Subject: ${input.subject}`,
    bodyTruncated ? `Body: ${bodyTruncated}` : '',
  ].filter(Boolean).join('\n');
}
