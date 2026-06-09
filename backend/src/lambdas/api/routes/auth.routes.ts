import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { authController } from '@/features/auth/auth.controller';
import { workspaceController } from '@/features/workspaces/workspace.controller';

export const authRouter = Router();

// Public routes (no auth required)
authRouter.post('/signup', authController.signup);
authRouter.post('/login', authController.login);
authRouter.post('/refresh', authController.refresh);
authRouter.post('/forgot-password', authController.forgotPassword);
authRouter.post('/reset-password', authController.resetPassword);
authRouter.get('/verify-email', authController.verifyEmailGet);
authRouter.post('/verify-email', authController.verifyEmail);
authRouter.post('/resend-verification', authController.resendVerification);

// Authenticated routes
authRouter.post('/logout', authenticate, authController.logout);
authRouter.get('/me', authenticate, authController.me);
authRouter.post('/change-password', authenticate, authController.changePassword);
authRouter.post('/switch-workspace', authenticate, workspaceController.switchWorkspace);
