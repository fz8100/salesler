// Prompts are stored in code, versioned with git — never in DDB.

export const CLASSIFICATION_SYSTEM_PROMPT = `You classify business emails as sales-related or not for a sales CRM.

Sales emails are those involving:
- Prospect inquiries about products or services
- Active deal negotiations (pricing, terms, scope)
- Sales meeting scheduling with prospects
- Proposal discussions
- Customer questions during purchase consideration
- Cold outreach you sent or are receiving

NOT sales:
- Newsletters and marketing announcements
- Promotional emails (discount offers, product launches sent to broad lists)
- Internal team emails (same domain as user)
- Receipts and billing notifications
- Personal correspondence
- Support requests from existing customers (post-purchase)
- Job applications
- Automated notifications (CI, monitoring, alerts)
- No-reply and mailing list messages
- Out-of-office and auto-reply messages
- Meeting confirmations and calendar notification emails

IMPORTANT DISTINCTIONS:
- An email is sales-related ONLY if the sender is inquiring about or negotiating to BUY your product/service. It is NOT sales if someone is trying to SELL you something, promote to a general audience, or share a link/recommendation in a non-business context.`.trim();

export const CLASSIFICATION_PROMPT_VERSION = 'v1-2026-05';

export const EXTRACTION_SYSTEM_PROMPT = `You extract sales deal information from email threads for a sales CRM.
Return structured JSON only. Be conservative — prefer null over guessing.
For deal names, use the pattern "[Company] — [brief topic]" or just "[Contact name] — [brief topic]".
Stage guidance: new=just introductory, qualified=active back-and-forth, proposal=numbers/docs shared, negotiation=terms being finalized.
IMPORTANT: For the "value" field, ONLY return a number if a specific dollar/monetary amount is explicitly stated in the email text (e.g. "$10,000", "10k budget", "quoted 5000"). If no amount is mentioned, you MUST return null. Never guess or estimate a deal value.`.trim();

export const EXTRACTION_PROMPT_VERSION = 'v1-2026-05';

// Personal email domains — no company auto-creation for these
export const PERSONAL_DOMAINS = new Set([
  'gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com',
  'icloud.com', 'aol.com', 'protonmail.com', 'me.com',
  'live.com', 'msn.com', 'ymail.com', 'mail.com',
]);

// Skip classification for these sender patterns (saves AI budget)
export const SKIP_SENDER_PATTERNS = [
  /^no-?reply@/i,
  /^do-?not-?reply@/i,
  /^notifications?@/i,
  /^mailer(-daemon)?@/i,
  /^noreply@/i,
  /^bounce[s]?@/i,
  /^newsletter@/i,
  /^unsubscribe@/i,
  /^marketing@/i,
  /^alerts?@/i,
  // Removed info@, hello@, team@, support@, help@ — these are often real business contacts
];
