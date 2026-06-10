import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { requireTier } from '../middleware/requireTier';
import { dashboardController } from '@/features/dashboard/dashboard.controller';

export const dashboardRouter = Router();
dashboardRouter.use(authenticate);

// Brief (pro+ only)
dashboardRouter.get('/brief', requireTier('pro'), dashboardController.getBrief);
dashboardRouter.post('/brief/regenerate', requireTier('pro'), dashboardController.regenerateBrief);

// Attention
dashboardRouter.get('/attention', dashboardController.getAttention);
dashboardRouter.post('/attention/:dealId/snooze', dashboardController.snoozeDeal);
dashboardRouter.post('/attention/:dealId/dismiss', dashboardController.dismissDeal);

// Reminders
dashboardRouter.get('/reminders', dashboardController.getReminders);
dashboardRouter.post('/reminders/:id/snooze', dashboardController.snoozeReminder);
dashboardRouter.post('/reminders/:id/dismiss', dashboardController.dismissReminder);

// Preferences
dashboardRouter.get('/preferences', dashboardController.getPreferences);
dashboardRouter.patch('/preferences', dashboardController.updatePreferences);

// Stats
dashboardRouter.get('/stats', dashboardController.getStats);

// Activity
dashboardRouter.get('/activity', dashboardController.getActivity);
