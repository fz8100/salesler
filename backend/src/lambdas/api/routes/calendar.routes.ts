import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { calendarController } from '@/features/calendar/calendar.controller';

export const calendarRouter = Router();

// OAuth callback does NOT require auth (Google redirects here)
calendarRouter.get('/callback', calendarController.handleCallback);

// All tiers can access calendar (Free: 1 account, Solo: 2, Team: 3/seat)
// Account count limits enforced in calendar.service.ts
calendarRouter.use(authenticate);

calendarRouter.get('/auth-url', calendarController.getAuthUrl);
calendarRouter.get('/status', calendarController.getStatus);
calendarRouter.get('/calendars', calendarController.listCalendars);
calendarRouter.patch('/config', calendarController.updateConfig);
calendarRouter.delete('/disconnect', calendarController.disconnect);
calendarRouter.get('/events', calendarController.getEvents);
calendarRouter.post('/events/:eventId/link-deal', calendarController.linkDeal);
calendarRouter.post('/events/:eventId/unlink', calendarController.unlinkDeal);
calendarRouter.post('/events/:eventId/prep-notes', calendarController.getPrepNotes);
