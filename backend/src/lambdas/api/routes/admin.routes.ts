import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { requireSuperAdmin } from '../middleware/requireSuperAdmin';
import { adminController } from '@/features/admin/admin.controller';

export const adminRouter = Router();
adminRouter.use(authenticate);
adminRouter.use(requireSuperAdmin);

// Overview
adminRouter.get('/overview', (req, res, next) => adminController.getOverview(req, res, next));

// Workspaces
adminRouter.get('/workspaces', (req, res, next) => adminController.listWorkspaces(req, res, next));
adminRouter.get('/workspaces/:id', (req, res, next) => adminController.getWorkspace(req, res, next));
adminRouter.post('/workspaces/:id/suspend', (req, res, next) => adminController.suspendWorkspace(req, res, next));
adminRouter.post('/workspaces/:id/unsuspend', (req, res, next) => adminController.unsuspendWorkspace(req, res, next));

// Users
adminRouter.get('/users', (req, res, next) => adminController.listUsers(req, res, next));
adminRouter.get('/users/:id', (req, res, next) => adminController.getUser(req, res, next));
adminRouter.post('/users/:id/lock', (req, res, next) => adminController.lockUser(req, res, next));
adminRouter.post('/users/:id/unlock', (req, res, next) => adminController.unlockUser(req, res, next));
adminRouter.post('/users/:id/force-password-reset', (req, res, next) => adminController.forcePasswordReset(req, res, next));
adminRouter.post('/users/:id/resend-verification', (req, res, next) => adminController.resendVerification(req, res, next));

// Global audit
adminRouter.get('/audit', (req, res, next) => adminController.listAudit(req, res, next));

// System
adminRouter.get('/system/superadmins', (req, res, next) => adminController.getSystemInfo(req, res, next));
adminRouter.get('/system/health', (req, res, next) => adminController.getHealth(req, res, next));
