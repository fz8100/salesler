import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { requireSuperAdmin } from '../middleware/requireSuperAdmin';
import { adminController } from '@/features/admin/admin.controller';

export const adminRouter = Router();
adminRouter.use(authenticate);
adminRouter.use(requireSuperAdmin);

// Overview
adminRouter.get('/overview', adminController.getOverview);

// Workspaces
adminRouter.get('/workspaces', adminController.listWorkspaces);
adminRouter.get('/workspaces/:id', adminController.getWorkspace);
adminRouter.post('/workspaces/:id/suspend', adminController.suspendWorkspace);
adminRouter.post('/workspaces/:id/unsuspend', adminController.unsuspendWorkspace);

// Users
adminRouter.get('/users', adminController.listUsers);
adminRouter.get('/users/:id', adminController.getUser);
adminRouter.post('/users/:id/lock', adminController.lockUser);
adminRouter.post('/users/:id/unlock', adminController.unlockUser);
adminRouter.post('/users/:id/force-password-reset', adminController.forcePasswordReset);
adminRouter.post('/users/:id/resend-verification', adminController.resendVerification);

// Global audit
adminRouter.get('/audit', adminController.listAudit);

// System
adminRouter.get('/system/superadmins', adminController.getSystemInfo);
adminRouter.get('/system/health', adminController.getHealth);
