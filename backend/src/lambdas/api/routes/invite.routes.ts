import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { inviteController } from '@/features/workspaces/invite.controller';

export const inviteRouter = Router();

// Public: validate invite token (no auth needed to view invite details)
inviteRouter.get('/:token', (req, res, next) => inviteController.getByToken(req, res, next));

// Authenticated: accept invite
inviteRouter.post('/:token/accept', authenticate, (req, res, next) => inviteController.accept(req, res, next));
