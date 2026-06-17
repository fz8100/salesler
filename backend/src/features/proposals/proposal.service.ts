import { proposalCrudService } from './proposal.service.crud';
import { proposalSectionsService } from './proposal.service.sections';
import { proposalAiService } from './proposal.service.ai';
import { proposalSharingService } from './proposal.service.sharing';

/**
 * Composed proposal service.
 *
 * Merges partial services (CRUD, sections, AI, sharing) into a single
 * `proposalService` object so that all existing consumers continue to work
 * without any import or interface changes.
 *
 * Each partial exports a disjoint set of method names, so spreading is safe.
 */
export const proposalService = {
  ...proposalCrudService,
  ...proposalSectionsService,
  ...proposalAiService,
  ...proposalSharingService,
};
