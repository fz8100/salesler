import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { notificationController } from '@/features/notifications/notification.controller';

export const notificationRouter = Router();

// S19.04: One-click unsubscribe (no auth — token-based, RFC 8058)
notificationRouter.post('/unsubscribe', notificationController.unsubscribe);

notificationRouter.use(authenticate);

notificationRouter.get('/', notificationController.list);
notificationRouter.get('/unread-count', notificationController.unreadCount);
notificationRouter.post('/read-all', notificationController.markAllRead);
notificationRouter.post('/:id/read', notificationController.markRead);
notificationRouter.get('/preferences', notificationController.getPreferences);
notificationRouter.patch('/preferences', notificationController.updatePreferences);
notificationRouter.post('/push/subscribe', notificationController.subscribePush);
