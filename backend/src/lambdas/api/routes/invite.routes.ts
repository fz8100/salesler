import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { inviteController } from '@/features/workspaces/invite.controller';

export const inviteRouter = Router();

// Public: validate invite token (no auth needed to view invite details)
inviteRouter.get('/:token', inviteController.getByToken);

// Authenticated: accept invite
inviteRouter.post('/:token/accept', authenticate, inviteController.accept);
