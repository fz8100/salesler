import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { requireOwner } from '../middleware/requireOwner';
import { billingController } from '@/features/billing/billing.controller';

export const billingRouter = Router();

// Authenticated + Owner only (except webhook)
billingRouter.get('/subscription', authenticate, requireOwner, (req, res, next) => billingController.getSubscription(req, res, next));
billingRouter.post('/checkout', authenticate, requireOwner, (req, res, next) => billingController.createCheckout(req, res, next));
billingRouter.post('/portal', authenticate, requireOwner, (req, res, next) => billingController.createPortalSession(req, res, next));
billingRouter.post('/cancel', authenticate, requireOwner, (req, res, next) => billingController.cancelSubscription(req, res, next));
billingRouter.post('/reactivate', authenticate, requireOwner, (req, res, next) => billingController.reactivateSubscription(req, res, next));
billingRouter.post('/change-cycle', authenticate, requireOwner, (req, res, next) => billingController.changeBillingCycle(req, res, next));
billingRouter.post('/downgrade', authenticate, requireOwner, (req, res, next) => billingController.downgradeSubscription(req, res, next));
billingRouter.post('/seats/add', authenticate, requireOwner, (req, res, next) => billingController.addSeat(req, res, next));
billingRouter.post('/seats/remove', authenticate, requireOwner, (req, res, next) => billingController.removeSeat(req, res, next));
billingRouter.get('/invoices', authenticate, requireOwner, (req, res, next) => billingController.listInvoices(req, res, next));
billingRouter.post('/trial', authenticate, requireOwner, (req, res, next) => billingController.startTrial(req, res, next));
billingRouter.post('/trial/extend', authenticate, requireOwner, (req, res, next) => billingController.extendTrial(req, res, next));

// Webhook — no auth (signature-verified in controller)
billingRouter.post('/webhook', (req, res, next) => billingController.handleWebhook(req, res, next));
