import { logger } from '@/lib/logger';
import { anthropic, MODELS } from '@/lib/ai';
import { NotFoundError, ValidationError } from '@/lib/errors';
import { recordUsage } from '@/features/ai/usage.service';
import { getBrandVoiceSystemBlock } from '@/features/workspaces/brandVoice.helper';
import { dealRepository } from '@/features/deals/deal.repository';
import { contactRepository } from '@/features/contacts/contact.repository';
import { activityRepository } from '@/features/deals/activity.repository';
import { calendarRepository } from './calendar.repository';
import type { AuthContext } from '@/features/auth/auth.types';
import type { CalendarEventRecord } from './calendar.types';
import type { LinkDealInput } from './calendar.schemas';

export const calendarServiceEvents = {
  async getEvents(
    ctx: AuthContext,
    date: string,
  ): Promise<CalendarEventRecord[]> {
    const events = await calendarRepository.listByUserAndDate(
      ctx.workspaceId,
      ctx.userId,
      date,
    );

    return events.sort((a, b) => a.start.localeCompare(b.start));
  },

  async linkDeal(
    ctx: AuthContext,
    eventId: string,
    input: LinkDealInput,
  ): Promise<void> {
    const deal = await dealRepository.getById(ctx.workspaceId, input.dealId);
    if (!deal || deal.deletedAt) {
      throw new NotFoundError('Deal not found');
    }

    const event = await calendarRepository.findByEventId(
      ctx.workspaceId,
      ctx.userId,
      eventId,
    );
    if (!event) {
      throw new NotFoundError('Calendar event not found');
    }

    // M-39: Verify the calendar event belongs to the caller's workspace
    if (event.workspaceId !== ctx.workspaceId) {
      throw new ValidationError('Calendar event does not belong to this workspace');
    }

    const date = event.start.slice(0, 10);
    await calendarRepository.linkDeal(
      ctx.workspaceId,
      ctx.userId,
      date,
      eventId,
      input.dealId,
      'user',
    );

    logger.info('Calendar event linked to deal', {
      workspaceId: ctx.workspaceId,
      eventId,
      dealId: input.dealId,
    });
  },

  async unlinkDeal(ctx: AuthContext, eventId: string): Promise<void> {
    const event = await calendarRepository.findByEventId(
      ctx.workspaceId,
      ctx.userId,
      eventId,
    );
    if (!event) {
      throw new NotFoundError('Calendar event not found');
    }

    // M-39: Verify the calendar event belongs to the caller's workspace
    if (event.workspaceId !== ctx.workspaceId) {
      throw new ValidationError('Calendar event does not belong to this workspace');
    }

    const date = event.start.slice(0, 10);
    await calendarRepository.unlinkDeal(ctx.workspaceId, ctx.userId, date, eventId);

    logger.info('Calendar event unlinked from deal', {
      workspaceId: ctx.workspaceId,
      eventId,
    });
  },

  // S17.03: AI-generated meeting prep notes
  async getPrepNotes(ctx: AuthContext, eventId: string): Promise<string> {
    const event = await calendarRepository.findByEventId(
      ctx.workspaceId,
      ctx.userId,
      eventId,
    );
    if (!event) {
      throw new NotFoundError('Calendar event not found');
    }

    // Build context from event data
    const attendeeList = event.attendees
      .map((a) => `${a.displayName ?? a.email} (${a.email}) — ${a.responseStatus}`)
      .join('\n  ');

    // Gather linked deal context if available
    let dealContext = '';
    if (event.linkedDealId) {
      const deal = await dealRepository.getById(ctx.workspaceId, event.linkedDealId);
      if (deal && !deal.deletedAt) {
        dealContext += `\nLINKED DEAL:\n- Name: ${deal.name}\n- Stage: ${deal.stageName ?? deal.stage}\n- Value: $${(deal.value / 100).toFixed(0)}`;
        if (deal.contactId) {
          const contact = await contactRepository.getById(ctx.workspaceId, deal.contactId).catch(() => null);
          if (contact) {
            dealContext += `\n- Primary Contact: ${contact.displayName} (${contact.email})`;
            if (contact.title) dealContext += `, ${contact.title}`;
            if (contact.companyName) dealContext += ` at ${contact.companyName}`;
          }
        }
        // Fetch recent activities for deal context
        const { items: activities } = await activityRepository.listByDeal(ctx.workspaceId, deal.dealId, { limit: 5 });
        if (activities.length > 0) {
          dealContext += '\n- Recent Activity:';
          for (const act of activities.slice(0, 3)) {
            dealContext += `\n  • ${act.type}: ${act.title} (${act.createdAt.slice(0, 10)})`;
          }
        }
      }
    }

    // Resolve attendee emails to known contacts
    let contactContext = '';
    const attendeeEmails = event.attendees.map((a) => a.email);
    for (const email of attendeeEmails.slice(0, 5)) {
      const contact = await contactRepository.findByEmail(ctx.workspaceId, email).catch(() => null);
      if (contact) {
        contactContext += `\n- ${contact.displayName} (${contact.email})`;
        if (contact.title) contactContext += `, ${contact.title}`;
        if (contact.companyName) contactContext += ` at ${contact.companyName}`;
      }
    }

    // Build system blocks with brand voice
    const systemBlocks: Array<{ type: 'text'; text: string; cache_control?: { type: 'ephemeral' } }> = [
      {
        type: 'text',
        text: `You are a meeting prep assistant for a sales professional. Generate concise, actionable prep notes for an upcoming meeting. Include:
1. Meeting overview (1-2 sentences)
2. Key attendees and their roles (if known)
3. Suggested talking points (3-5 bullets)
4. Questions to ask (2-3)
5. Action items to prepare before the meeting

Keep notes concise and practical. Use markdown formatting.`,
      },
    ];

    const brandBlock = await getBrandVoiceSystemBlock(ctx.workspaceId);
    if (brandBlock) {
      systemBlocks.push(brandBlock);
    }

    const userMessage = `Generate prep notes for this meeting:

MEETING DETAILS:
- Title: ${event.title}
- Date/Time: ${event.start} to ${event.end}
- Location: ${event.location ?? 'Not specified'}
- Description: ${event.description ?? 'None'}
- Attendees:
  ${attendeeList || 'None listed'}
${dealContext}
${contactContext ? `\nKNOWN CONTACTS:\n${contactContext}` : ''}`;

    const response = await anthropic.messages.create({
      model: MODELS.HAIKU,
      max_tokens: 800,
      system: systemBlocks,
      messages: [{ role: 'user', content: userMessage }],
    });

    const notes = response.content
      .filter((b) => b.type === 'text')
      .map((b) => b.text)
      .join('');

    recordUsage({
      workspaceId: ctx.workspaceId,
      feature: 'calendar_prep_notes',
      model: MODELS.HAIKU,
      usage: {
        input_tokens: response.usage.input_tokens,
        output_tokens: response.usage.output_tokens,
        cache_creation_input_tokens: (response.usage as { cache_creation_input_tokens?: number }).cache_creation_input_tokens,
        cache_read_input_tokens: (response.usage as { cache_read_input_tokens?: number }).cache_read_input_tokens,
      },
    }).catch((err: unknown) => { logger.warn('Failed to record prep notes usage', { err }); });

    logger.info('Prep notes generated', { workspaceId: ctx.workspaceId, eventId });
    return notes;
  },
};
