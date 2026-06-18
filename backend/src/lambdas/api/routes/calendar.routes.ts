import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { calendarController } from '@/features/calendar/calendar.controller';

export const calendarRouter = Router();

// OAuth callback does NOT require auth (Google redirects here)
calendarRouter.get('/callback', (req, res, next) => calendarController.handleCallback(req, res, next));

// All tiers can access calendar (Free: 1 account, Solo: 2, Team: 3/seat)
// Account count limits enforced in calendar.service.ts
calendarRouter.use(authenticate);

calendarRouter.get('/auth-url', (req, res, next) => calendarController.getAuthUrl(req, res, next));
calendarRouter.get('/status', (req, res, next) => calendarController.getStatus(req, res, next));
calendarRouter.get('/calendars', (req, res, next) => calendarController.listCalendars(req, res, next));
calendarRouter.patch('/config', (req, res, next) => calendarController.updateConfig(req, res, next));
calendarRouter.delete('/disconnect', (req, res, next) => calendarController.disconnect(req, res, next));
calendarRouter.get('/events', (req, res, next) => calendarController.getEvents(req, res, next));
calendarRouter.post('/events/:eventId/link-deal', (req, res, next) => calendarController.linkDeal(req, res, next));
calendarRouter.post('/events/:eventId/unlink', (req, res, next) => calendarController.unlinkDeal(req, res, next));
calendarRouter.post('/events/:eventId/prep-notes', (req, res, next) => calendarController.getPrepNotes(req, res, next));
