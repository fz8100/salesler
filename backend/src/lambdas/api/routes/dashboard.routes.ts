import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { requireTier } from '../middleware/requireTier';
import { dashboardController } from '@/features/dashboard/dashboard.controller';

export const dashboardRouter = Router();
dashboardRouter.use(authenticate);

// Brief (solo+ only)
dashboardRouter.get('/brief', requireTier('solo'), (req, res, next) => dashboardController.getBrief(req, res, next));
dashboardRouter.post('/brief/regenerate', requireTier('solo'), (req, res, next) => dashboardController.regenerateBrief(req, res, next));

// Attention
dashboardRouter.get('/attention', (req, res, next) => dashboardController.getAttention(req, res, next));
dashboardRouter.post('/attention/:dealId/snooze', (req, res, next) => dashboardController.snoozeDeal(req, res, next));
dashboardRouter.post('/attention/:dealId/dismiss', (req, res, next) => dashboardController.dismissDeal(req, res, next));

// Reminders
dashboardRouter.get('/reminders', (req, res, next) => dashboardController.getReminders(req, res, next));
dashboardRouter.post('/reminders/:id/snooze', (req, res, next) => dashboardController.snoozeReminder(req, res, next));
dashboardRouter.post('/reminders/:id/dismiss', (req, res, next) => dashboardController.dismissReminder(req, res, next));

// Preferences
dashboardRouter.get('/preferences', (req, res, next) => dashboardController.getPreferences(req, res, next));
dashboardRouter.patch('/preferences', (req, res, next) => dashboardController.updatePreferences(req, res, next));

// Stats
dashboardRouter.get('/stats', (req, res, next) => dashboardController.getStats(req, res, next));

// Activity
dashboardRouter.get('/activity', (req, res, next) => dashboardController.getActivity(req, res, next));
