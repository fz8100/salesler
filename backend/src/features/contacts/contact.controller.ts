import type { Request, Response, NextFunction } from 'express';
import { ok, created, noContent } from '@/lib/response';
import { logger } from '@/lib/logger';
import { contactService } from './contact.service';
import { onboardingAnalyticsService } from '@/features/onboarding/analytics.service';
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

      // Fix 5.7: Track aha moment (fire-and-forget)
      onboardingAnalyticsService
        .recordAhaMoment(req.auth.userId, 'first_contact_created', { contactId: contact.contactId })
        .catch((err: unknown) => { logger.warn('Failed to record aha moment', { err }); });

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

  async exportContacts(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const csv = await contactService.exportContactsCsv(req.auth);
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="contacts.csv"');
      res.send(csv);
    } catch (err) {
      next(err);
    }
  },

  async bulkDeleteContacts(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { ids } = req.body as { ids?: string[] };
      if (!Array.isArray(ids) || ids.length === 0) {
        res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'ids must be a non-empty array' } });
        return;
      }
      const result = await contactService.bulkDeleteContacts(req.auth, ids);
      ok(res, result);
    } catch (err) {
      next(err);
    }
  },

  // ─── Contact Sub-Resources ───

  async getContactDeals(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const deals = await contactService.getContactDeals(req.auth, req.params.id);
      ok(res, { deals });
    } catch (err) {
      next(err);
    }
  },

  async getContactActivity(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const limit = Math.min(Number(req.query.limit) || 20, 50);
      const activities = await contactService.getContactActivity(req.auth, req.params.id, limit);
      ok(res, { activities });
    } catch (err) {
      next(err);
    }
  },

  async getContactProposals(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const proposals = await contactService.getContactProposals(req.auth, req.params.id);
      ok(res, { proposals });
    } catch (err) {
      next(err);
    }
  },

  async addContactNote(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { content } = req.body as { content?: string };
      if (!content?.trim()) {
        res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Note content is required' } });
        return;
      }
      const note = await contactService.addContactNote(req.auth, req.params.id, content.trim());
      created(res, note);
    } catch (err) {
      next(err);
    }
  },

  async getContactTags(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const contact = await contactService.getContact(req.auth, req.params.id);
      ok(res, { tags: contact.tags });
    } catch (err) {
      next(err);
    }
  },

  async updateContactTags(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { tags } = req.body as { tags?: string[] };
      if (!Array.isArray(tags)) {
        res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Tags must be an array' } });
        return;
      }
      const updated = await contactService.updateContactTags(req.auth, req.params.id, tags);
      ok(res, { tags: updated });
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
