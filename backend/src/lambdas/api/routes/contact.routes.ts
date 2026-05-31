import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { contactController } from '@/features/contacts/contact.controller';

export const contactRouter = Router();
contactRouter.use(authenticate);

// Contacts (People)
contactRouter.get('/', contactController.listContacts);
contactRouter.post('/', contactController.createContact);
contactRouter.get('/:id', contactController.getContact);
contactRouter.patch('/:id', contactController.updateContact);
contactRouter.delete('/:id', contactController.deleteContact);
