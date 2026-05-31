import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { emailController } from '@/features/email/email.controller';

export const emailRouter = Router();
emailRouter.use(authenticate);

emailRouter.get('/', emailController.listEmails);
emailRouter.post('/send', emailController.sendEmail);
emailRouter.get('/threads/:threadId', emailController.getThread);
emailRouter.get('/:id', emailController.getEmail);
emailRouter.patch('/:id', emailController.updateEmail);
emailRouter.post('/:id/feedback', emailController.submitFeedback);
