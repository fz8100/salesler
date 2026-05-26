import jwt from 'jsonwebtoken';
import { env } from './env';
import { AuthenticationError } from './errors';

export interface JwtClaims {
  sub: string;
  ws: string;
  role: 'owner' | 'member';
  tier: 'free' | 'solo' | 'pro' | 'team';
  sid: string;
  sa?: true; // only present if superadmin
}

// PEM keys may be stored as single-line strings with literal \n in env vars.
// GitHub Actions secrets and .env.dev both use this convention.
function toPem(raw: string): string {
  return raw.replace(/\\n/g, '\n');
}

export function signAccessToken(claims: JwtClaims): string {
  return jwt.sign(claims, toPem(env.JWT_PRIVATE_KEY), {
    algorithm: 'ES256',
    expiresIn: '15m',
  });
}

export function verifyJwt(token: string): JwtClaims {
  try {
    return jwt.verify(token, toPem(env.JWT_PUBLIC_KEY), { algorithms: ['ES256'] }) as JwtClaims;
  } catch {
    throw new AuthenticationError();
  }
}
