import { ulid } from 'ulid';
import { contactRepository } from '@/features/contacts/contact.repository';
import { dealRepository } from '@/features/deals/deal.repository';
import { activityRepository } from '@/features/deals/activity.repository';
import { calendarRepository } from './calendar.repository';
import { classifyEvents } from './calendar.classifier';
import type { CalendarEventRecord, CalendarAttendee } from './calendar.types';
import type { GoogleEvent } from './calendar.google';

const CLASSIFY_BATCH_SIZE = 5;
const AUTO_LINK_CONFIDENCE_THRESHOLD = 0.85;

export function processGoogleEvents(
  googleEvents: GoogleEvent[],
  workspaceId: string,
  userId: string,
  calendarId: string,
): CalendarEventRecord[] {
  const now = new Date().toISOString();
  const results: CalendarEventRecord[] = [];

  for (const ge of googleEvents) {
    if (!ge.id) continue;

    const startStr = ge.start?.dateTime ?? ge.start?.date ?? now;
    const endStr = ge.end?.dateTime ?? ge.end?.date ?? startStr;
    const allDay = !ge.start?.dateTime;

    const attendees: CalendarAttendee[] = (ge.attendees ?? [])
      .filter(
        (a): a is { email: string; displayName?: string; responseStatus?: string } =>
          !!a.email && !a.self,
      )
      .map((a) => ({
        email: a.email,
        displayName: a.displayName,
        responseStatus:
          (a.responseStatus as CalendarAttendee['responseStatus']) ?? 'needsAction',
      }));

    results.push({
      eventId: ge.id,
      workspaceId,
      userId,
      calendarId,
      title: ge.summary ?? '(No title)',
      description: ge.description?.slice(0, 2000),
      location: ge.location,
      start: startStr,
      end: endStr,
      allDay,
      attendees,
      linkSource: 'none',
      status: (ge.status as CalendarEventRecord['status']) ?? 'confirmed',
      createdAt: now,
      updatedAt: now,
    });
  }

  return results;
}

export async function classifyAndLink(
  workspaceId: string,
  events: CalendarEventRecord[],
): Promise<void> {
  for (let i = 0; i < events.length; i += CLASSIFY_BATCH_SIZE) {
    const batch = events.slice(i, i + CLASSIFY_BATCH_SIZE);

    const itemsForClassification = await Promise.all(
      batch.map(async (event) => {
        const matchingDeals: {
          dealId: string;
          name: string;
          contactEmail?: string;
        }[] = [];

        for (const attendee of event.attendees) {
          const contact = await contactRepository.findByEmail(
            workspaceId,
            attendee.email,
          );
          if (contact) {
            const deals = await dealRepository.listByContact(
              workspaceId,
              contact.contactId,
            );
            for (const deal of deals) {
              if (deal.status === 'open' && !deal.deletedAt) {
                matchingDeals.push({
                  dealId: deal.dealId,
                  name: deal.name,
                  contactEmail: attendee.email,
                });
              }
            }
          }
        }

        return { event, matchingDeals };
      }),
    );

    const results = await classifyEvents(workspaceId, itemsForClassification);

    for (const [eventId, classification] of results) {
      const event = batch.find((e) => e.eventId === eventId);
      if (!event) continue;

      event.isSalesRelevant = classification.isSalesRelevant;

      if (
        classification.isSalesRelevant &&
        classification.confidence > AUTO_LINK_CONFIDENCE_THRESHOLD &&
        classification.suggestedDealId
      ) {
        const date = event.start.slice(0, 10);
        await calendarRepository.linkDeal(
          workspaceId,
          event.userId,
          date,
          event.eventId,
          classification.suggestedDealId,
          'auto',
          classification.confidence,
        );

        await activityRepository.create({
          activityId: `act_${ulid()}`,
          dealId: classification.suggestedDealId,
          workspaceId,
          type: 'meeting_scheduled',
          title: event.title,
          description: `Meeting on ${new Date(event.start).toLocaleDateString()} with ${event.attendees.map((a) => a.displayName ?? a.email).join(', ')}`,
          metadata: {
            eventId: event.eventId,
            start: event.start,
            end: event.end,
            attendees: event.attendees.map((a) => a.email),
            aiConfidence: classification.confidence,
          },
          createdAt: new Date().toISOString(),
        });
      }
    }
  }
}
