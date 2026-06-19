import { ulid } from 'ulid';
import { createHash } from 'node:crypto';
import { simpleParser } from 'mailparser';
import { logger } from '@/lib/logger';
import { publishEvent, publishRealtimeEvent } from '@/lib/eventbridge';
import { REALTIME_EVENTS } from '@/constants/realtimeEvents';
import { contactAutoCreateService } from '@/features/contacts/contactAutoCreate.service';
import { putObject } from '@/lib/s3';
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
  if (references) {
    const refs = references.split(/\s+/).filter(Boolean);
    if (refs.length > 0) {
      const firstRef = refs[0];
      if (!firstRef) return createHash('sha256').update(messageId).digest('hex').slice(0, 16);
      return createHash('sha256').update(firstRef).digest('hex').slice(0, 16);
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

export const emailService = {
  async ingestEmail(
    workspaceId: string,
    integrationEmail: string,
    message: ImapMessage,
    opts?: { skipClassificationEvent?: boolean },
  ): Promise<EmailRecord | null> {
    const messageId = message.envelope.messageId ?? `hash-${createHash('sha256').update(message.source.toString()).digest('hex').slice(0, 16)}`;

    // Deduplicate by Message-ID
    const exists = await emailRepository.existsByMessageId(workspaceId, messageId);
    if (exists) {
      return null;
    }

    const parsed = await simpleParser(message.source);

    const fromAddr = message.envelope.from?.[0]?.address ?? 'unknown';
    const fromName = message.envelope.from?.[0]?.name;
    const toAddrs = (message.envelope.to ?? [])
      .map((a) => a.address)
      .filter((a): a is string => !!a);

    const references = Array.isArray(parsed.references) 
      ? parsed.references.join(' ') 
      : (parsed.references || '');

    const threadId = computeThreadId(messageId, message.envelope.inReplyTo, references);

    const text = parsed.text || '';
    const html = parsed.html || parsed.textAsHtml || '';
    const snippet = extractSnippet(text || html);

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

    // Check for newsletter/bulk email headers
    const headers = parsed.headers;
    const listUnsubscribe = headers.get('list-unsubscribe');
    const precedence = String(headers.get('precedence') ?? '');
    const xMailer = String(headers.get('x-mailer') ?? '');
    const isLikelyNewsletter = !!(listUnsubscribe || precedence.toLowerCase() === 'bulk' || (xMailer && /newsletter/i.test(xMailer)));

    const processedAttachments: NonNullable<EmailRecord['attachments']> = [];
    if (parsed.attachments && parsed.attachments.length > 0) {
      for (const att of parsed.attachments) {
        if (!att.content) continue;
        const attachmentId = `att_${ulid()}`;
        const filename = att.filename || 'unnamed_attachment';
        const s3Key = `attachments/${workspaceId}/${emailId}/${attachmentId}-${filename}`;
        const contentType = att.contentType || 'application/octet-stream';
        
        await putObject(s3Key, att.content, contentType);
        
        processedAttachments.push({
          attachmentId,
          filename,
          contentType,
          size: att.size || att.content.length,
          s3Key,
        });
      }
    }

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
      bodyText: text.slice(0, 50000),
      bodyHtml: html.slice(0, 100000),
      snippet,
      direction,
      channel: 'email',
      isRead: direction === 'outbound',
      _search: searchField,
      receivedAt,
      createdAt: new Date().toISOString(),
      attachments: processedAttachments.length > 0 ? processedAttachments : undefined,
      isLikelyNewsletter,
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
    }).catch((err: unknown) => { logger.warn('Failed to publish email.received realtime event', { err, emailId }); });

    // Fix 6.12: Auto-create contact from inbound email sender (fire-and-forget)
    if (direction === 'inbound' && fromAddr !== 'unknown') {
      contactAutoCreateService
        .ensureContactFromEmail(workspaceId, fromAddr, fromName, integrationEmail)
        .catch((err: unknown) => { logger.warn('Failed to auto-create contact from email', { err, fromAddr }); });
    }

    logger.info('Email ingested', { workspaceId, emailId, from: fromAddr, direction });
    return email;
  },
};
