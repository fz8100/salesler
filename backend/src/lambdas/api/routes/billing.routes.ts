import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { requireOwner } from '../middleware/requireOwner';
import { billingController } from '@/features/billing/billing.controller';

export const billingRouter = Router();

// Authenticated + Owner only (except webhook)
billingRouter.get('/subscription', authenticate, requireOwner, billingController.getSubscription);
billingRouter.post('/checkout', authenticate, requireOwner, billingController.createCheckout);
billingRouter.post('/portal', authenticate, requireOwner, billingController.createPortalSession);
billingRouter.post('/cancel', authenticate, requireOwner, billingController.cancelSubscription);
billingRouter.post('/reactivate', authenticate, requireOwner, billingController.reactivateSubscription);
billingRouter.post('/change-cycle', authenticate, requireOwner, billingController.changeBillingCycle);
billingRouter.post('/seats/add', authenticate, requireOwner, billingController.addSeat);
billingRouter.post('/seats/remove', authenticate, requireOwner, billingController.removeSeat);
billingRouter.get('/invoices', authenticate, requireOwner, billingController.listInvoices);
billingRouter.post('/trial', authenticate, requireOwner, billingController.startTrial);
billingRouter.post('/trial/extend', authenticate, requireOwner, billingController.extendTrial);

// Webhook — no auth (signature-verified in controller)
billingRouter.post('/webhook', billingController.handleWebhook);
