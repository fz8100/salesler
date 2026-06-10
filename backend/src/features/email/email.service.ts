import { ulid } from 'ulid';
import { createHash } from 'node:crypto';
import { logger } from '@/lib/logger';
import { publishEvent, publishRealtimeEvent } from '@/lib/eventbridge';
import { REALTIME_EVENTS } from '@/constants/realtimeEvents';
import { contactAutoCreateService } from '@/features/contacts/contactAutoCreate.service';
import { emailRepository } from './email.repository';
import type { EmailRecord } from './email.types';

interface ImapMessage {
  envelope: {
    messageId?: string;
    from?: Array<{ address?: string; name?: string }>;
    to?: Array<{ address?: string; name?: string }>;
    cc?: Array<{ address?: string; name?: string }>;
    subject?: string;
    date?: Date;
    inReplyTo?: string;
  };
  source: Buffer;
  headers?: Map<string, string>;
}

function computeThreadId(messageId: string, inReplyTo?: string, references?: string): string {
  // Use the first message in the References chain, or In-Reply-To, or the messageId itself
  if (references) {
    const refs = references.split(/\s+/).filter(Boolean);
    if (refs.length > 0) {
      return createHash('sha256').update(refs[0]!).digest('hex').slice(0, 16);
    }
  }
  if (inReplyTo) {
    return createHash('sha256').update(inReplyTo).digest('hex').slice(0, 16);
  }
  return createHash('sha256').update(messageId).digest('hex').slice(0, 16);
}

function extractSnippet(text: string, maxLen = 80): string {
  return text
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

// TODO [M-18]: Replace this homegrown MIME parser with the `mailparser` library.
// Install: `npm install mailparser` + `npm install -D @types/mailparser`
// Usage:  import { simpleParser } from 'mailparser';
//         const parsed = await simpleParser(source);
//         return { text: parsed.text, html: parsed.html };
// The regex-based approach below fails on:
//   - Nested multipart boundaries (e.g., multipart/alternative inside multipart/mixed)
//   - Content-Transfer-Encoding (base64, quoted-printable) — decoded text is garbled
//   - Non-UTF-8 charsets
//   - Emails with attachments preceding the text parts
function parseBodyFromSource(source: Buffer): { text?: string; html?: string } {
  const raw = source.toString('utf8');

  // Simple extraction — look for text/plain and text/html parts
  const textMatch = raw.match(/Content-Type:\s*text\/plain[^]*?\r?\n\r?\n([^]*?)(?=\r?\n--|\r?\n\.\r?\n|$)/i);
  const htmlMatch = raw.match(/Content-Type:\s*text\/html[^]*?\r?\n\r?\n([^]*?)(?=\r?\n--|\r?\n\.\r?\n|$)/i);

  return {
    text: textMatch?.[1]?.trim(),
    html: htmlMatch?.[1]?.trim(),
  };
}

export const emailService = {
  async ingestEmail(
    workspaceId: string,
    integrationEmail: string,
    message: ImapMessage,
    opts?: { skipClassificationEvent?: boolean },
  ): Promise<EmailRecord | null> {
    const messageId = message.envelope.messageId ?? `generated-${ulid()}`;

    // Deduplicate by Message-ID
    const exists = await emailRepository.existsByMessageId(workspaceId, messageId);
    if (exists) {
      return null;
    }

    const fromAddr = message.envelope.from?.[0]?.address ?? 'unknown';
    const fromName = message.envelope.from?.[0]?.name;
    const toAddrs = (message.envelope.to ?? [])
      .map((a) => a.address)
      .filter((a): a is string => !!a);

    // Extract References header from source
    // TODO [M-18]: With mailparser, use `parsed.references` instead of regex extraction
    const sourceStr = message.source.toString('utf8');
    const referencesMatch = sourceStr.match(/^References:\s*(.+)$/im);
    const references = referencesMatch?.[1]?.trim();

    const threadId = computeThreadId(messageId, message.envelope.inReplyTo, references);

    const { text, html } = parseBodyFromSource(message.source);
    const snippet = extractSnippet(text ?? html ?? '');

    // Determine direction
    const direction = fromAddr.toLowerCase() === integrationEmail.toLowerCase()
      ? 'outbound'
      : 'inbound';

    const emailId = `em_${ulid()}`;
    const receivedAt = message.envelope.date?.toISOString() ?? new Date().toISOString();

    const subject = message.envelope.subject ?? '(no subject)';
    const searchField = [fromAddr, fromName, subject, snippet]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    const email: EmailRecord = {
      emailId,
      workspaceId,
      integrationEmail,
      messageId,
      threadId,
      from: fromAddr,
      fromName,
      to: toAddrs,
      cc: (message.envelope.cc ?? []).map((a) => a.address).filter((a): a is string => !!a),
      subject,
      bodyText: text?.slice(0, 50000),
      bodyHtml: html?.slice(0, 100000),
      snippet,
      direction,
      channel: 'email',
      isRead: direction === 'outbound',
      _search: searchField,
      receivedAt,
      createdAt: new Date().toISOString(),
    };

    try {
      await emailRepository.create(email);
    } catch (err) {
      // ConditionalCheckFailedException means duplicate — skip
      if ((err as { name?: string }).name === 'ConditionalCheckFailedException') {
        return null;
      }
      throw err;
    }

    // Publish domain event for downstream processing (AI classification).
    // When emails are ingested in bulk (IMAP sync), the caller passes
    // skipClassificationEvent=true and fires a single batch event after
    // the loop to avoid per-email API calls.
    if (!opts?.skipClassificationEvent) {
      await publishEvent('email.received', {
        workspaceId,
        emailId,
        threadId,
        from: fromAddr,
        subject: email.subject,
        direction,
      });
    }

    // Broadcast real-time event to inbox subscribers (fire-and-forget)
    publishRealtimeEvent([`workspace:${workspaceId}`], {
      type: REALTIME_EVENTS.EMAIL_RECEIVED,
      workspaceId,
      emailId,
      threadId,
      from: fromAddr,
      fromName: email.fromName,
      subject: email.subject,
      snippet: email.snippet,
      direction,
      receivedAt: email.receivedAt,
    }).catch((err) => logger.warn('Failed to publish email.received realtime event', { err, emailId }));

    // Fix 6.12: Auto-create contact from inbound email sender (fire-and-forget)
    if (direction === 'inbound' && fromAddr !== 'unknown') {
      contactAutoCreateService
        .ensureContactFromEmail(workspaceId, fromAddr, fromName, integrationEmail)
        .catch((err) => logger.warn('Failed to auto-create contact from email', { err, fromAddr }));
    }

    logger.info('Email ingested', { workspaceId, emailId, from: fromAddr, direction });
    return email;
  },
};
