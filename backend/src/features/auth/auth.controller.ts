import type { Request, Response, NextFunction } from 'express';
import { env } from '@/lib/env';
import { ok } from '@/lib/response';
import { authService } from './auth.service';
import {
  signupSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  resendVerificationSchema,
  changePasswordSchema,
} from './auth.schemas';

function buildRefreshCookieOpts(rememberMe = false) {
  return {
    httpOnly: true,
    secure: env.STAGE !== 'dev',
    sameSite: 'lax' as const,
    path: '/',
    maxAge: rememberMe ? 90 * 24 * 3600 * 1000 : 30 * 24 * 3600 * 1000,
    domain:
      env.STAGE === 'dev'
        ? undefined
        : `.${new URL(env.APP_URL).hostname.split('.').slice(-2).join('.')}`,
  };
}

export const authController = {
  async signup(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = signupSchema.parse(req.body);
      await authService.signup(body, req.ip ?? 'unknown');
      ok(res, { message: 'Check your email to verify your account' });
    } catch (err) {
      next(err);
    }
  },

  async login(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = loginSchema.parse(req.body);
      const result = await authService.login(
        body,
        req.ip ?? 'unknown',
        req.headers['user-agent'] ?? 'unknown',
      );

      res.cookie('refresh_token', result.refreshToken, buildRefreshCookieOpts(body.rememberMe));

      ok(res, {
        accessToken: result.accessToken,
        expiresIn: result.expiresIn,
        user: result.user,
      });
    } catch (err) {
      next(err);
    }
  },

  async refresh(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const refreshToken = req.cookies?.refresh_token as string | undefined;
      if (!refreshToken) {
        res.status(401).json({
          success: false,
          error: { code: 'AUTHENTICATION_REQUIRED', message: 'No refresh token' },
        });
        return;
      }

      const result = await authService.refresh(refreshToken);

      res.cookie('refresh_token', result.refreshToken, buildRefreshCookieOpts());

      ok(res, {
        accessToken: result.accessToken,
        expiresIn: result.expiresIn,
        user: result.user,
      });
    } catch (err) {
      next(err);
    }
  },

  async logout(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await authService.logout(req.auth.userId, req.auth.sessionId);
      res.clearCookie('refresh_token', buildRefreshCookieOpts());
      ok(res, { message: 'Logged out' });
    } catch (err) {
      next(err);
    }
  },

  async forgotPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { email } = forgotPasswordSchema.parse(req.body);
      await authService.forgotPassword(email, req.ip ?? 'unknown');
      ok(res, { message: 'If that email exists, we sent a reset link' });
    } catch (err) {
      next(err);
    }
  },

  async resetPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { token, password } = resetPasswordSchema.parse(req.body);
      await authService.resetPassword(token, password);
      ok(res, { message: 'Password updated. You can now sign in.' });
    } catch (err) {
      next(err);
    }
  },

  async verifyEmail(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { token } = verifyEmailSchema.parse(req.body);
      await authService.verifyEmail(token);
      ok(res, { message: 'Email verified' });
    } catch (err) {
      next(err);
    }
  },

  async verifyEmailGet(req: Request, res: Response, _next: NextFunction): Promise<void> {
    try {
      const { token } = verifyEmailSchema.parse(req.query);
      await authService.verifyEmail(token);
      // Redirect to login with success message
      res.redirect(`${env.APP_URL}/login?verified=true`);
    } catch (err) {
      // Redirect to login with error on failure
      res.redirect(`${env.APP_URL}/login?verified=false`);
    }
  },

  async resendVerification(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { email } = resendVerificationSchema.parse(req.body);
      await authService.resendVerification(email);
      ok(res, { message: 'If that email exists and is unverified, we sent a new verification link' });
    } catch (err) {
      next(err);
    }
  },

  async changePassword(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);
      await authService.changePassword(req.auth, currentPassword, newPassword);
      ok(res, { message: 'Password changed successfully' });
    } catch (err) {
      next(err);
    }
  },

  async me(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const user = await authService.getMe(req.auth.userId);
      if (!user) {
        res.status(404).json({
          success: false,
          error: { code: 'NOT_FOUND', message: 'User not found' },
        });
        return;
      }
      ok(res, user);
    } catch (err) {
      next(err);
    }
  },
};
