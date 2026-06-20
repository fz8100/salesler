import { inviteServiceCrud } from './invite.service.crud';
import { inviteServiceAcceptance } from './invite.service.acceptance';
import { inviteServiceLeave } from './invite.service.leave';

export const inviteService = {
  ...inviteServiceCrud,
  ...inviteServiceAcceptance,
  ...inviteServiceLeave,
};
