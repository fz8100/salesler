import { createHash } from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { verifyJwt } from '@/lib/jwt';
import { logger } from '@/lib/logger';
import { AuthenticationError } from '@/lib/errors';
import { apiKeyService } from '@/features/apiKeys/apiKey.service';
import { apiKeyRepository } from '@/features/apiKeys/apiKey.repository';
import { membershipRepository } from '@/features/workspaces/membership.repository';
import type { AuthContext } from '@/features/auth/auth.types';
import type { Tier } from '@/constants';

declare module 'express-serve-static-core' {
  interface Request {
    auth: AuthContext;
  }
}

function hashToken(raw: string): string {
  return createHash('sha256').update(raw).digest('hex');
}

export async function authenticate(req: Request, res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw new AuthenticationError();

    const token = header.slice(7);

    if (token.startsWith('apikey_')) {
      // API key auth path — resolve via service layer
      const hash = hashToken(token);
      const apiKey = await apiKeyService.resolveFromHash(hash);

      // Look up the API key creator's actual membership role
      const membership = await membershipRepository.get(apiKey.workspaceId, apiKey.createdBy);
      req.auth = {
        userId: apiKey.createdBy,
        workspaceId: apiKey.workspaceId,
        role: membership?.role ?? 'member',
        tier: apiKey.tier as Tier,
        sessionId: `apikey_${apiKey.keyId}`,
        isSuperAdmin: false,
        scopes: apiKey.scopes,
      };

      // Fire-and-forget lastUsedAt update
      apiKeyRepository
        .updateLastUsed(apiKey.workspaceId, apiKey.keyId, new Date().toISOString())
        .catch((err: unknown) => { logger.warn('Failed to update API key lastUsedAt', { error: (err as Error).message }); });
    } else {
      // JWT auth path (existing)
      const claims = verifyJwt(token);

      req.auth = {
        userId: claims.sub,
        workspaceId: claims.ws,
        role: claims.role,
        tier: claims.tier,
        sessionId: claims.sid,
        isSuperAdmin: claims.sa === true,
        emailVerified: claims.emailVerified,
      };

      // Require email verification for all authenticated endpoints except auth operations
      const skipVerificationPaths = ['/auth/verify-email', '/auth/resend-verification', '/auth/logout', '/auth/me'];
      const needsVerification = !skipVerificationPaths.some(p => req.path.startsWith(p));
      if (needsVerification && req.auth.emailVerified === false) {
        res.status(403).json({
          success: false,
          error: { code: 'EMAIL_NOT_VERIFIED', message: 'Please verify your email address' }
        });
        return;
      }
    }
    next();
  } catch (err) {
    next(err);
  }
}
