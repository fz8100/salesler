import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { emailController } from '@/features/email/email.controller';

export const emailRouter = Router();
emailRouter.use(authenticate);

emailRouter.get('/', (req, res, next) => emailController.listEmails(req, res, next));
emailRouter.post('/send', (req, res, next) => emailController.sendEmail(req, res, next));
emailRouter.get('/threads/:threadId', (req, res, next) => emailController.getThread(req, res, next));
emailRouter.get('/:id', (req, res, next) => emailController.getEmail(req, res, next));
emailRouter.patch('/:id', (req, res, next) => emailController.updateEmail(req, res, next));
emailRouter.post('/:id/archive', (req, res, next) => emailController.archiveEmail(req, res, next));
emailRouter.post('/:id/snooze', (req, res, next) => emailController.snoozeEmail(req, res, next));
emailRouter.delete('/:id/deal', (req, res, next) => emailController.unlinkDeal(req, res, next));
emailRouter.get('/:id/attachments/:attachmentId', (req, res, next) => emailController.getAttachment(req, res, next));
emailRouter.post('/:id/deal', (req, res, next) => emailController.createDealFromEmail(req, res, next));
emailRouter.post('/:id/feedback', (req, res, next) => emailController.submitFeedback(req, res, next));
