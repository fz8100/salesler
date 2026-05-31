import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { emailController } from '@/features/email/email.controller';

export const emailRouter = Router();
emailRouter.use(authenticate);

emailRouter.post('/send', emailController.sendEmail);
emailRouter.get('/', emailController.listEmails);
emailRouter.get('/threads/:threadId', emailController.getThread);
