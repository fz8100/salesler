import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { requireTier } from '../middleware/requireTier';
import { calendarController } from '@/features/calendar/calendar.controller';

export const calendarRouter = Router();

// OAuth callback does NOT require auth (Google redirects here)
calendarRouter.get('/callback', calendarController.handleCallback);

// All other routes require authentication + solo tier (S20.01)
calendarRouter.use(authenticate);
calendarRouter.use(requireTier('solo'));

calendarRouter.get('/auth-url', calendarController.getAuthUrl);
calendarRouter.get('/status', calendarController.getStatus);
calendarRouter.get('/calendars', calendarController.listCalendars);
calendarRouter.patch('/config', calendarController.updateConfig);
calendarRouter.delete('/disconnect', calendarController.disconnect);
calendarRouter.get('/events', calendarController.getEvents);
calendarRouter.post('/events/:eventId/link-deal', calendarController.linkDeal);
calendarRouter.post('/events/:eventId/unlink', calendarController.unlinkDeal);
calendarRouter.post('/events/:eventId/prep-notes', calendarController.getPrepNotes);
