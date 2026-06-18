import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { contactController } from '@/features/contacts/contact.controller';

export const contactRouter = Router();
contactRouter.use(authenticate);

// Contacts (People)
contactRouter.get('/', (req, res, next) => contactController.listContacts(req, res, next));
contactRouter.post('/', (req, res, next) => contactController.createContact(req, res, next));
contactRouter.post('/bulk-delete', (req, res, next) => contactController.bulkDeleteContacts(req, res, next));
contactRouter.get('/export', (req, res, next) => contactController.exportContacts(req, res, next));
contactRouter.get('/:id', (req, res, next) => contactController.getContact(req, res, next));
contactRouter.patch('/:id', (req, res, next) => contactController.updateContact(req, res, next));
contactRouter.delete('/:id', (req, res, next) => contactController.deleteContact(req, res, next));

// Contact sub-resources
contactRouter.get('/:id/deals', (req, res, next) => contactController.getContactDeals(req, res, next));
contactRouter.get('/:id/activity', (req, res, next) => contactController.getContactActivity(req, res, next));
contactRouter.get('/:id/proposals', (req, res, next) => contactController.getContactProposals(req, res, next));
contactRouter.post('/:id/notes', (req, res, next) => contactController.addContactNote(req, res, next));
contactRouter.get('/:id/tags', (req, res, next) => contactController.getContactTags(req, res, next));
contactRouter.put('/:id/tags', (req, res, next) => contactController.updateContactTags(req, res, next));
