import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { authController } from '@/features/auth/auth.controller';
import { workspaceController } from '@/features/workspaces/workspace.controller';

export const authRouter = Router();

// Public routes (no auth required)
authRouter.post('/signup', (req, res, next) => authController.signup(req, res, next));
authRouter.post('/login', (req, res, next) => authController.login(req, res, next));
authRouter.post('/refresh', (req, res, next) => authController.refresh(req, res, next));
authRouter.post('/forgot-password', (req, res, next) => authController.forgotPassword(req, res, next));
authRouter.post('/reset-password', (req, res, next) => authController.resetPassword(req, res, next));
authRouter.get('/verify-email', (req, res, next) => authController.verifyEmailGet(req, res, next));
authRouter.post('/verify-email', (req, res, next) => authController.verifyEmail(req, res, next));
authRouter.post('/resend-verification', (req, res, next) => authController.resendVerification(req, res, next));

// Authenticated routes
authRouter.post('/logout', authenticate, (req, res, next) => authController.logout(req, res, next));
authRouter.get('/me', authenticate, (req, res, next) => authController.me(req, res, next));
authRouter.post('/change-password', authenticate, (req, res, next) => authController.changePassword(req, res, next));
authRouter.post('/switch-workspace', authenticate, (req, res, next) => workspaceController.switchWorkspace(req, res, next));
