import type { Request, Response, NextFunction } from 'express';
import { ok, created, noContent } from '@/lib/response';
import { contactService } from './contact.service';
import {
  createContactSchema,
  updateContactSchema,
  createCompanySchema,
  updateCompanySchema,
  listQuerySchema,
} from './contact.schemas';

export const contactController = {
  // ─── Contacts (People) ───

  async listContacts(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = listQuerySchema.parse(req.query);
      const result = await contactService.listContacts(req.auth, query);
      ok(res, result);
    } catch (err) {
      next(err);
    }
  },

  async getContact(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const contact = await contactService.getContact(req.auth, req.params.id);
      ok(res, contact);
    } catch (err) {
      next(err);
    }
  },

  async createContact(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = createContactSchema.parse(req.body);
      const contact = await contactService.createContact(req.auth, input);
      created(res, contact);
    } catch (err) {
      next(err);
    }
  },

  async updateContact(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = updateContactSchema.parse(req.body);
      await contactService.updateContact(req.auth, req.params.id, input);
      ok(res, { message: 'Contact updated' });
    } catch (err) {
      next(err);
    }
  },

  async deleteContact(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await contactService.deleteContact(req.auth, req.params.id);
      noContent(res);
    } catch (err) {
      next(err);
    }
  },

  // ─── Companies ───

  async listCompanies(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = listQuerySchema.parse(req.query);
      const result = await contactService.listCompanies(req.auth, query);
      ok(res, result);
    } catch (err) {
      next(err);
    }
  },

  async getCompany(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const company = await contactService.getCompany(req.auth, req.params.id);
      ok(res, company);
    } catch (err) {
      next(err);
    }
  },

  async createCompany(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = createCompanySchema.parse(req.body);
      const company = await contactService.createCompany(req.auth, input);
      created(res, company);
    } catch (err) {
      next(err);
    }
  },

  async updateCompany(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = updateCompanySchema.parse(req.body);
      await contactService.updateCompany(req.auth, req.params.id, input);
      ok(res, { message: 'Company updated' });
    } catch (err) {
      next(err);
    }
  },

  async deleteCompany(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await contactService.deleteCompany(req.auth, req.params.id);
      noContent(res);
    } catch (err) {
      next(err);
    }
  },
};
