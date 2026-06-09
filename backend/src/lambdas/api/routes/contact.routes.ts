import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { contactController } from '@/features/contacts/contact.controller';

export const contactRouter = Router();
contactRouter.use(authenticate);

// Contacts (People)
contactRouter.get('/', contactController.listContacts);
contactRouter.post('/', contactController.createContact);
contactRouter.post('/bulk-delete', contactController.bulkDeleteContacts);
contactRouter.get('/export', contactController.exportContacts);
contactRouter.get('/:id', contactController.getContact);
contactRouter.patch('/:id', contactController.updateContact);
contactRouter.delete('/:id', contactController.deleteContact);

// Contact sub-resources
contactRouter.get('/:id/deals', contactController.getContactDeals);
contactRouter.get('/:id/activity', contactController.getContactActivity);
contactRouter.get('/:id/proposals', contactController.getContactProposals);
contactRouter.post('/:id/notes', contactController.addContactNote);
contactRouter.get('/:id/tags', contactController.getContactTags);
contactRouter.put('/:id/tags', contactController.updateContactTags);
