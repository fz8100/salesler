import { dodoEventService as dodoEventValidation } from './dodoEvent.validation';
import { dodoEventService as dodoEventHandlers } from './dodoEvent.handlers';

export const dodoEventService = {
  ...dodoEventValidation,
  ...dodoEventHandlers,
};
