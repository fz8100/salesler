import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { notificationController } from '@/features/notifications/notification.controller';

export const notificationRouter = Router();

// S19.04: One-click unsubscribe (no auth — token-based, RFC 8058)
notificationRouter.post('/unsubscribe', (req, res, next) => notificationController.unsubscribe(req, res, next));

notificationRouter.use(authenticate);

notificationRouter.get('/', (req, res, next) => notificationController.list(req, res, next));
notificationRouter.get('/unread-count', (req, res, next) => notificationController.unreadCount(req, res, next));
notificationRouter.post('/read-all', (req, res, next) => notificationController.markAllRead(req, res, next));
notificationRouter.post('/:id/read', (req, res, next) => notificationController.markRead(req, res, next));
notificationRouter.get('/preferences', (req, res, next) => notificationController.getPreferences(req, res, next));
notificationRouter.patch('/preferences', (req, res, next) => notificationController.updatePreferences(req, res, next));
notificationRouter.post('/push/subscribe', (req, res, next) => notificationController.subscribePush(req, res, next));
