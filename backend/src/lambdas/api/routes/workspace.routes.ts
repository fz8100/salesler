import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { requireTier } from '../middleware/requireTier';
import { workspaceController } from '@/features/workspaces/workspace.controller';
import { inviteController } from '@/features/workspaces/invite.controller';
import { brandVoiceController } from '@/features/workspaces/brandVoice.controller';

export const workspaceRouter = Router();
workspaceRouter.use(authenticate);

// Brand Voice (must be before /:id to avoid param conflicts)
workspaceRouter.get('/brand-voice', (req, res, next) => brandVoiceController.get(req, res, next));
workspaceRouter.patch('/brand-voice', requireTier('solo'), (req, res, next) => brandVoiceController.update(req, res, next));
workspaceRouter.post('/brand-voice/preview', requireTier('solo'), (req, res, next) => brandVoiceController.preview(req, res, next));
workspaceRouter.post('/brand-voice/reset', requireTier('solo'), (req, res, next) => brandVoiceController.reset(req, res, next));

// Workspace CRUD
workspaceRouter.get('/', (req, res, next) => workspaceController.list(req, res, next));
workspaceRouter.post('/', (req, res, next) => workspaceController.create(req, res, next));
workspaceRouter.get('/:id', (req, res, next) => workspaceController.get(req, res, next));
workspaceRouter.patch('/:id', (req, res, next) => workspaceController.update(req, res, next));
workspaceRouter.delete('/:id', (req, res, next) => workspaceController.delete(req, res, next));

// Invites (owner actions)
workspaceRouter.post('/:id/invites', (req, res, next) => inviteController.create(req, res, next));
workspaceRouter.get('/:id/invites', (req, res, next) => inviteController.listByWorkspace(req, res, next));
workspaceRouter.delete('/:id/invites/:inviteId', (req, res, next) => inviteController.cancel(req, res, next));
workspaceRouter.post('/:id/invites/:inviteId/resend', (req, res, next) => inviteController.resend(req, res, next));

// Members
workspaceRouter.get('/:id/members', (req, res, next) => inviteController.listMembers(req, res, next));
workspaceRouter.post('/:id/members/:userId/remove', (req, res, next) => inviteController.removeMember(req, res, next));
workspaceRouter.patch('/:id/members/:userId', (req, res, next) => inviteController.updateMemberRole(req, res, next));
workspaceRouter.post('/:id/leave', (req, res, next) => inviteController.leave(req, res, next));
