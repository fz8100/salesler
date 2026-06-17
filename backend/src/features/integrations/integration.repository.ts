import { integrationRepository as integrationRepositoryCore } from './integration.repository.core';
import { integrationRepository as integrationRepositorySync } from './integration.repository.sync';

export const integrationRepository = {
  ...integrationRepositoryCore,
  ...integrationRepositorySync,
};
