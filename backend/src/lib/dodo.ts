import DodoPayments from 'dodopayments';
import { env } from './env';

export const dodoClient = new DodoPayments({
  bearerToken: env.DODO_API_KEY,
  environment: env.STAGE === 'prod' ? 'live_mode' : 'test_mode',
  webhookKey: env.DODO_WEBHOOK_SECRET,
});
