import { calendarServiceAuth } from './calendar.service.auth';
import { calendarServiceEvents } from './calendar.service.events';
import { calendarServiceConfig } from './calendar.service.config';

/**
 * Calendar service — barrel file composing sub-modules.
 *
 * Sub-modules:
 *  - calendar.service.auth.ts   – getAuthUrl, handleCallback
 *  - calendar.service.events.ts – getEvents, linkDeal, unlinkDeal, getPrepNotes
 *  - calendar.service.config.ts – getStatus, listCalendars, updateConfig, disconnect
 *
 * Shared helpers (findUserIntegration, ensureFreshToken) live in
 * calendar.service.helpers.ts.
 */
export const calendarService = {
  ...calendarServiceAuth,
  ...calendarServiceEvents,
  ...calendarServiceConfig,
};
