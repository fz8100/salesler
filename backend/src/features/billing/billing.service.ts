import * as subscription from './billing.service.subscription';
import * as trials from './billing.service.trials';
import * as downgrade from './billing.service.downgrade';

export const billingService = {
  getSubscription: subscription.getSubscription,
  createCheckout: subscription.createCheckout,
  createPortalSession: subscription.createPortalSession,
  cancelSubscription: subscription.cancelSubscription,
  reactivateSubscription: subscription.reactivateSubscription,
  changeBillingCycle: subscription.changeBillingCycle,
  downgradeSubscription: downgrade.downgradeSubscription,
  listInvoices: subscription.listInvoices,
  startTrial: trials.startTrial,
  extendTrial: trials.extendTrial,
  addSeat: trials.addSeat,
  removeSeat: trials.removeSeat,
};
