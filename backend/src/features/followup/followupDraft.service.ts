import { followupDraftGenerator } from './followupDraft.generator';
import { followupDraftRefiner } from './followupDraft.refiner';

export const followupDraftService = {
  ...followupDraftGenerator,
  ...followupDraftRefiner,
};
