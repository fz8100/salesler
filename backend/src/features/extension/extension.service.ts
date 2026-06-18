import { ulid } from 'ulid';
import { createHash } from 'node:crypto';
import { logger } from '@/lib/logger';
import { checkRateLimit } from '@/lib/rateLimit';
import { publishEvent, publishRealtimeEvent } from '@/lib/eventbridge';
import { REALTIME_EVENTS } from '@/constants/realtimeEvents';
import { extensionRepository } from './extension.repository';
import { contactRepository } from '@/features/contacts/contact.repository';
import { companyRepository } from '@/features/contacts/company.repository';
import type { AuthContext } from '@/features/auth/auth.types';
import type { DmConversationRecord } from './extension.types';
import type { IngestInput, UpdateConversationInput, HeartbeatInput, ListConversationsQuery } from './extension.schemas';
import { emailRepository } from '@/features/email/email.repository';
import type { InboxChannel } from '@/features/email/email.types';

const CURRENT_VERSION = '1.0.0';

export const extensionService = {
  async ingestMessage(
    ctx: AuthContext,
    input: IngestInput,
  ): Promise<{ messageId: string; conversationId: string; contactId?: string }> {
    // Rate limit: 1000 messages per day per user
    await checkRateLimit(`ext:ingest:${ctx.userId}`, 1000, 86400);

    const { source, conversationId, participant, message, isGroup } = input;
    const now = new Date().toISOString();

    // Generate a stable messageId if not provided
    const messageId = message.messageId
      || `hash_${createHash('sha256').update(`${source}:${conversationId}:${message.timestamp}:${message.text.slice(0, 100)}`).digest('hex').slice(0, 16)}`;

    // Upsert conversation (create if not exists)
    let conversation = await extensionRepository.getConversation(
      ctx.workspaceId,
      source,
      conversationId,
    );

    if (!conversation) {
      conversation = {
        workspaceId: ctx.workspaceId,
        source,
        conversationId,
        participantHandle: participant.handle,
        participantName: participant.displayName || participant.handle,
        participantProfileUrl: participant.profileUrl,
        participantCompany: participant.company,
        participantRole: participant.role,
        isSynced: false,
        isGroup,
        lastMessageAt: message.timestamp,
        createdAt: now,
        updatedAt: now,
      };
      await extensionRepository.upsertConversation(conversation);

      // Publish conversation update event
      publishRealtimeEvent([`workspace:${ctx.workspaceId}`], {
        type: REALTIME_EVENTS.DM_CONVERSATION_UPDATED,
        workspaceId: ctx.workspaceId,
        conversationId,
        source,
      }).catch((err: unknown) => { logger.warn('Failed to publish dm conversation realtime event', { err }); });
    } else {
      // Update lastMessageAt if newer
      if (!conversation.lastMessageAt || message.timestamp > conversation.lastMessageAt) {
        await extensionRepository.updateConversationLastMessage(
          ctx.workspaceId,
          source,
          conversationId,
          message.timestamp,
        ).catch((err: unknown) => { logger.warn('Failed to update conversation lastMessageAt', { err }); });
      }
      // Update participant info if changed
      if (participant.company && participant.company !== conversation.participantCompany) {
        conversation.participantCompany = participant.company;
      }
    }

    // Only store messages for synced conversations
    if (!conversation.isSynced) {
      logger.info('Conversation not synced — skipping message storage', {
        workspaceId: ctx.workspaceId,
        source,
        conversationId,
      });
      return { messageId, conversationId };
    }

    // Idempotent message creation
    const inserted = await extensionRepository.createMessage({
      workspaceId: ctx.workspaceId,
      conversationId,
      source,
      messageId,
      senderHandle: message.isFromSelf ? 'self' : participant.handle,
      senderName: message.isFromSelf ? 'You' : (participant.displayName || participant.handle),
      text: message.text,
      attachmentUrls: message.attachmentUrls,
      isFromSelf: message.isFromSelf,
      timestamp: message.timestamp,
      createdAt: now,
    });

    if (!inserted) {
      logger.info('Duplicate message — skipping', { messageId, conversationId });
      return { messageId, conversationId, contactId: conversation.contactId };
    }

    // Bridge DM to inbox: create an EmailRecord so it appears in the /email API
    emailRepository.create({
      emailId: `dm_msg_${ulid()}`,
      workspaceId: ctx.workspaceId,
      integrationEmail: 'extension',
      messageId: `${source}_${messageId}`,
      threadId: `dm_${conversationId}`,
      from: participant.handle,
      fromName: participant.displayName || participant.handle,
      to: [],
      subject: `DM from ${participant.displayName || participant.handle}`,
      bodyText: message.text.slice(0, 500),
      snippet: message.text.slice(0, 150),
      direction: message.isFromSelf ? 'outbound' : 'inbound',
      channel: source as InboxChannel,
      isRead: false,
      _search: [(participant.displayName || participant.handle), participant.handle, message.text.slice(0, 200)].join(' ').toLowerCase(),
      receivedAt: message.timestamp,
      createdAt: now,
    }).catch((err: unknown) => { logger.warn('Failed to bridge DM to inbox', { err, messageId }); });

    // Skip self-messages for AI classification
    if (!message.isFromSelf) {
      // Auto-create contact if not already linked
      let contactId = conversation.contactId;
      if (!contactId) {
        contactId = await this.autoCreateContact(ctx, participant, conversation);
      }

      // Publish EventBridge event for AI classification
      publishEvent('extension.dm_received', {
        workspaceId: ctx.workspaceId,
        conversationId,
        source,
        participantHandle: participant.handle,
        participantName: participant.displayName || participant.handle,
        messageText: message.text,
        messageId,
      }).catch((err: unknown) => { logger.warn('Failed to publish extension.dm_received event', { err }); });

      // Publish realtime event
      publishRealtimeEvent([`workspace:${ctx.workspaceId}`], {
        type: REALTIME_EVENTS.DM_RECEIVED,
        workspaceId: ctx.workspaceId,
        conversationId,
        source,
        participantHandle: participant.handle,
        participantName: participant.displayName || participant.handle,
        messagePreview: message.text.slice(0, 100),
      }).catch((err: unknown) => { logger.warn('Failed to publish dm.received realtime event', { err }); });

      return { messageId, conversationId, contactId };
    }

    return { messageId, conversationId, contactId: conversation.contactId };
  },

  async autoCreateContact(
    ctx: AuthContext,
    participant: IngestInput['participant'],
    conversation: DmConversationRecord,
  ): Promise<string | undefined> {
    try {
      // Check if a contact with this handle already exists (dedup by handle)
      if (participant.handle) {
        const existingContacts = await contactRepository.list(ctx.workspaceId, {
          search: participant.handle,
          limit: 10,
        });
        const existingContact = existingContacts.items.find(
          (c) => c.notes?.includes(`Handle: ${participant.handle}`),
        );
        if (existingContact) {
          // Link existing contact to conversation
          await extensionRepository.updateConversationContact(
            ctx.workspaceId,
            conversation.source,
            conversation.conversationId,
            existingContact.contactId,
          );

          logger.info('Linked existing contact from DM', {
            contactId: existingContact.contactId,
            handle: participant.handle,
            workspaceId: ctx.workspaceId,
          });

          // Create company record if participant has company data
          if (participant.company) {
            await this.ensureCompanyRecord(ctx, participant.company).catch(
              (err: unknown) => { logger.warn('Failed to create company record', { err }); },
            );
          }

          return existingContact.contactId;
        }
      }

      // Try to find existing contact by profile URL in notes
      // For DM contacts we create them with the handle as a lookup key
      const nameParts = (participant.displayName || participant.handle).split(' ');
      const firstName = nameParts[0] ?? participant.handle;
      const lastName = nameParts.slice(1).join(' ');
      const contactId = `ct_${ulid()}`;
      const now = new Date().toISOString();

      await contactRepository.create({
        contactId,
        workspaceId: ctx.workspaceId,
        type: 'person',
        email: '',
        firstName,
        lastName,
        displayName: participant.displayName || participant.handle,
        title: participant.role,
        companyName: participant.company,
        tags: [],
        source: 'auto_dm' as ContactRecord['source'],
        notes: participant.profileUrl ? `Profile: ${participant.profileUrl}\nHandle: ${participant.handle}` : `Handle: ${participant.handle}`,
        emailDomain: undefined,
        _search: [firstName, lastName, participant.handle, participant.company].filter(Boolean).join(' ').toLowerCase(),
        createdAt: now,
        updatedAt: now,
      } as Parameters<typeof contactRepository.create>[0]);

      // Link contact to conversation
      await extensionRepository.updateConversationContact(
        ctx.workspaceId,
        conversation.source,
        conversation.conversationId,
        contactId,
      );

      logger.info('Auto-created contact from DM', {
        contactId,
        handle: participant.handle,
        workspaceId: ctx.workspaceId,
      });

      // Create company record if participant has company data
      if (participant.company) {
        await this.ensureCompanyRecord(ctx, participant.company).catch(
          (err: unknown) => { logger.warn('Failed to create company record', { err }); },
        );
      }

      return contactId;
    } catch (err) {
      logger.warn('Failed to auto-create contact from DM', { err, handle: participant.handle });
      return undefined;
    }
  },

  async ensureCompanyRecord(
    ctx: AuthContext,
    companyName: string,
  ): Promise<string | undefined> {
    try {
      // Check if a company with this name already exists
      const existingCompanies = await companyRepository.list(ctx.workspaceId, {
        search: companyName,
        limit: 5,
      });
      const existingCompany = existingCompanies.items.find(
        (c) => c.name.toLowerCase() === companyName.toLowerCase(),
      );
      if (existingCompany) {
        return existingCompany.companyId;
      }

      // Create new company record
      const companyId = `comp_${ulid()}`;
      const now = new Date().toISOString();

      await companyRepository.create({
        companyId,
        workspaceId: ctx.workspaceId,
        name: companyName,
        tags: [],
        source: 'auto_dm' as CompanyRecord['source'],
        _search: companyName.toLowerCase(),
        peopleCount: 1,
        dealsCount: 0,
        createdAt: now,
        updatedAt: now,
      });

      logger.info('Auto-created company record from DM', {
        companyId,
        name: companyName,
        workspaceId: ctx.workspaceId,
      });

      return companyId;
    } catch (err) {
      logger.warn('Failed to auto-create company record', { err, companyName });
      return undefined;
    }
  },

  async listConversations(
    ctx: AuthContext,
    opts: ListConversationsQuery,
  ): Promise<{ conversations: DmConversationRecord[]; cursor?: string }> {
    const result = await extensionRepository.listConversations(
      ctx.workspaceId,
      opts.limit,
      opts.cursor,
    );
    return { conversations: result.items, cursor: result.cursor };
  },

  async updateConversation(
    ctx: AuthContext,
    source: string,
    conversationId: string,
    input: UpdateConversationInput,
  ): Promise<void> {
    await extensionRepository.updateConversationSync(
      ctx.workspaceId,
      source as 'twitter_dm' | 'linkedin_dm',
      conversationId,
      input.isSynced,
    );

    publishRealtimeEvent([`workspace:${ctx.workspaceId}`], {
      type: REALTIME_EVENTS.DM_CONVERSATION_UPDATED,
      workspaceId: ctx.workspaceId,
      conversationId,
      source,
      isSynced: input.isSynced,
    }).catch((err: unknown) => { logger.warn('Failed to publish dm conversation update realtime event', { err }); });

    logger.info('DM conversation sync toggled', {
      workspaceId: ctx.workspaceId,
      source,
      conversationId,
      isSynced: input.isSynced,
    });
  },

  heartbeat(
    ctx: AuthContext,
    input: HeartbeatInput,
  ): { ok: true; version: string; updateRequired: boolean } {
    if (input.errors && input.errors.length > 0) {
      for (const err of input.errors) {
        logger.warn('Extension parser error reported', {
          workspaceId: ctx.workspaceId,
          source: err.source,
          error: err.error,
          timestamp: err.timestamp,
        });
      }
    }

    return {
      ok: true,
      version: CURRENT_VERSION,
      updateRequired: input.version !== CURRENT_VERSION,
    };
  },
};

// Type import for the auto-create contact workaround
import type { ContactRecord, CompanyRecord } from '@/features/contacts/contact.types';
