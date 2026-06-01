import { logger } from '@/lib/logger';
import { syncAllCalendars } from '@/features/calendar/calendar.sync';

export const handler = async (): Promise<void> => {
  logger.info('Calendar worker started');

  try {
    await syncAllCalendars();
  } catch (err) {
    logger.error('Calendar worker failed', err);
    throw err;
  }

  logger.info('Calendar worker completed');
};
