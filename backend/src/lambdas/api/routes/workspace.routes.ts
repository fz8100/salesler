import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { workspaceController } from '@/features/workspaces/workspace.controller';
import { inviteController } from '@/features/workspaces/invite.controller';

export const workspaceRouter = Router();
workspaceRouter.use(authenticate);

// Workspace CRUD
workspaceRouter.get('/', workspaceController.list);
workspaceRouter.post('/', workspaceController.create);
workspaceRouter.get('/:id', workspaceController.get);
workspaceRouter.patch('/:id', workspaceController.update);
workspaceRouter.delete('/:id', workspaceController.delete);

// Invites (owner actions)
workspaceRouter.post('/:id/invites', inviteController.create);
workspaceRouter.get('/:id/invites', inviteController.listByWorkspace);
workspaceRouter.delete('/:id/invites/:inviteId', inviteController.cancel);

// Members
workspaceRouter.get('/:id/members', inviteController.listMembers);
workspaceRouter.post('/:id/members/:userId/remove', inviteController.removeMember);
workspaceRouter.patch('/:id/members/:userId', inviteController.updateMemberRole);
