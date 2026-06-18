import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { contactController } from '@/features/contacts/contact.controller';

export const companyRouter = Router();
companyRouter.use(authenticate);

companyRouter.get('/', (req, res, next) => contactController.listCompanies(req, res, next));
companyRouter.post('/', (req, res, next) => contactController.createCompany(req, res, next));
companyRouter.get('/:id', (req, res, next) => contactController.getCompany(req, res, next));
companyRouter.patch('/:id', (req, res, next) => contactController.updateCompany(req, res, next));
companyRouter.delete('/:id', (req, res, next) => contactController.deleteCompany(req, res, next));
