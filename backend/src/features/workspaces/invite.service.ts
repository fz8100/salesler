import { inviteServiceCrud } from './invite.service.crud';
import { inviteServiceAcceptance } from './invite.service.acceptance';

export const inviteService = {
  ...inviteServiceCrud,
  ...inviteServiceAcceptance,
};
