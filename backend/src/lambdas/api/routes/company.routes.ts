import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { contactController } from '@/features/contacts/contact.controller';

export const companyRouter = Router();
companyRouter.use(authenticate);

companyRouter.get('/', contactController.listCompanies);
companyRouter.post('/', contactController.createCompany);
companyRouter.get('/:id', contactController.getCompany);
companyRouter.patch('/:id', contactController.updateCompany);
companyRouter.delete('/:id', contactController.deleteCompany);
