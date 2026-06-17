import { emailRepository as emailRepositoryWrites } from './email.repository.writes';
import { emailRepository as emailRepositoryQueries } from './email.repository.queries';

export const emailRepository = {
  ...emailRepositoryWrites,
  ...emailRepositoryQueries,
};
