import type { Request, Response, NextFunction } from 'express';
import { verifyJwt } from '@/lib/jwt';
import { AuthenticationError } from '@/lib/errors';
import type { AuthContext } from '@/features/auth/auth.types';

declare module 'express-serve-static-core' {
  interface Request {
    auth: AuthContext;
  }
}

export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw new AuthenticationError();

    const token = header.slice(7);
    const claims = verifyJwt(token);

    req.auth = {
      userId: claims.sub,
      workspaceId: claims.ws,
      role: claims.role,
      tier: claims.tier,
      sessionId: claims.sid,
      isSuperAdmin: claims.sa === true,
    };
    next();
  } catch (err) {
    next(err);
  }
}
