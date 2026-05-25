---
name: auth-implementation
description: Authentication, sessions, and role-based redirection (including superadmin) for this sales OS. Use this skill whenever the user asks to build, modify, or fix anything involving login, signup, logout, password (set/reset/change), JWT, sessions, tokens, refresh tokens, "remember me", auth middleware, protected routes, password hashing, email verification, account lockout, multi-workspace switching, session revocation, or the superadmin login/redirect flow. Trigger this skill even for "small" auth changes — auth bugs are security incidents. Do not write any auth-related code without reading this skill first. No exceptions.
---

# Authentication Implementation

Custom JWT auth with argon2id password hashing, rotating refresh tokens, and role-based post-login redirect (regular user → `/dashboard`, superadmin → `/admin`).

**Read `project-conventions`, `code-quality-standards`, and `building-backend` first.**

## Architecture

```
Client (Next.js)                    Server (Express on Lambda)
─────────────────                   ──────────────────────────
                                          
 [Login form]                            
      │                                  
      │ POST /auth/login {email, password}
      ├──────────────────────────────►  POST /auth/login
      │                                    ├─ Verify password (argon2id)
      │                                    ├─ Issue access token (15min, JWT)
      │                                    ├─ Issue refresh token (30day, httpOnly cookie)
      │                                    ├─ Return {accessToken, user{..., isSuperAdmin}}
      │  ◄────────  200 OK              
      │                                  
 [Client redirect]                       
   if isSuperAdmin → /admin              
   else → /dashboard                     
```

## Tokens

### Access Token (JWT)
- **Lifetime:** 15 minutes
- **Storage:** In-memory only (React context/Zustand). NEVER localStorage.
- **Algorithm:** ES256 (ECDSA P-256). Smaller than RS256, fast verify.
- **Claims:**
  ```json
  {
    "sub": "usr_01H8...",
    "ws": "ws_01H8...",
    "role": "owner",
    "tier": "pro",
    "sa": true,                
    "sid": "sess_01H8...",
    "iat": 1716580000,
    "exp": 1716580900
  }
  ```
  `sa` = isSuperAdmin (only present if `true`, omitted otherwise).

### Refresh Token
- **Lifetime:** 30 days, rotating
- **Storage:** httpOnly + Secure + SameSite=Lax cookie at `Path=/auth`
- **Format:** Random 32-byte string (NOT a JWT). Stored hashed in DDB.
- **Per-session:** one per (user, device).

### Why this design
- Short-lived access = small blast radius if leaked
- Rotating refresh = stolen-token reuse detectable
- httpOnly cookie = JS XSS can't exfiltrate
- In-memory access = XSS gets at most 15 min

## Password Hashing: argon2id Only

```typescript
// backend/src/features/auth/auth.service.ts
import argon2 from 'argon2';

const ARGON2_OPTS = {
  type: argon2.argon2id,
  memoryCost: 19456, // 19 MiB
  timeCost: 2,
  parallelism: 1,
} as const;

const hash = await argon2.hash(password, ARGON2_OPTS);
const valid = await argon2.verify(hash, password);
```

**NEVER:**
- ❌ bcrypt (use argon2id — OWASP current best practice)
- ❌ SHA family of password
- ❌ MD5 of anything sensitive
- ❌ Custom hashing

## JWT Sign/Verify

```typescript
// backend/src/lib/jwt.ts
import jwt from 'jsonwebtoken';
import { env } from './env';

interface JwtClaims {
  sub: string;
  ws: string;
  role: 'owner' | 'member';
  tier: 'free' | 'solo' | 'pro' | 'team';
  sid: string;
  sa?: true; // only present if superadmin
}

export function signAccessToken(claims: JwtClaims): string {
  return jwt.sign(claims, env.JWT_PRIVATE_KEY, {
    algorithm: 'ES256',
    expiresIn: '15m',
  });
}

export function verifyJwt(token: string): JwtClaims {
  try {
    return jwt.verify(token, env.JWT_PUBLIC_KEY, { algorithms: ['ES256'] }) as JwtClaims;
  } catch {
    throw new AuthenticationError();
  }
}
```

**Keys are in Lambda env vars** (set by GitHub Actions from GH secrets). NOT in code, NOT in Secrets Manager.

Key generation (one-time):
```bash
openssl ecparam -name prime256v1 -genkey -noout -out jwt-private.pem
openssl ec -in jwt-private.pem -pubout -out jwt-public.pem
# Base64 each, store as GH Actions secrets: JWT_PRIVATE_KEY, JWT_PUBLIC_KEY
```

## Refresh Token Generation

```typescript
// backend/src/features/auth/auth.service.ts
import { randomBytes, createHash } from 'node:crypto';

function generateRefreshToken(): { raw: string; hash: string } {
  const raw = randomBytes(32).toString('hex');
  const hash = createHash('sha256').update(raw).digest('hex');
  return { raw, hash };
}
```

DDB stores the **hash**, not the raw token. On refresh, hash the incoming token and look up.

## Signup Flow

```typescript
// backend/src/features/auth/auth.service.ts
export const authService = {
  async signup(input: SignupInput, ipAddress: string): Promise<void> {
    await checkRateLimit(`signup:${ipAddress}`, 3, 3600);
    
    const email = input.email.toLowerCase();
    const existing = await userRepository.getByEmail(email);
    if (existing) {
      // Don't reveal existence — same response as success
      return;
    }
    
    const passwordHash = await argon2.hash(input.password, ARGON2_OPTS);
    const userId = `usr_${ulid()}`;
    const verifyToken = randomBytes(32).toString('hex');
    const verifyTokenHash = createHash('sha256').update(verifyToken).digest('hex');
    
    await userRepository.create({
      userId,
      email,
      passwordHash,
      name: input.name,
      emailVerified: false,
      verifyTokenHash,
      verifyTokenExpiresAt: Date.now() + 24 * 3600 * 1000,
      isSuperAdmin: false,
      createdAt: new Date().toISOString(),
    });
    
    await sesService.sendEmail({
      to: email,
      template: 'verifyEmail',
      data: { verifyUrl: `${env.APP_URL}/verify-email?token=${verifyToken}&u=${userId}` },
    });
  },
};
```

## Login Flow

```typescript
async login(input: LoginInput, ipAddress: string, userAgent: string): Promise<LoginResult> {
  await checkRateLimit(`login:${ipAddress}`, 5, 900);
  
  const email = input.email.toLowerCase();
  const user = await userRepository.getByEmail(email);
  
  const valid = user && await argon2.verify(user.passwordHash, input.password);
  if (!valid) {
    await sleep(50 + Math.random() * 100); // mitigate timing attacks
    throw new AuthenticationError('Invalid email or password');
  }
  
  if (user.lockedUntil && user.lockedUntil > Date.now()) {
    throw new AuthenticationError('Account temporarily locked');
  }
  
  if (!user.emailVerified) {
    throw new AppError('Please verify your email first', 'EMAIL_NOT_VERIFIED', 403);
  }
  
  const isSuperAdmin = env.SUPERADMIN_USER_IDS.includes(user.userId) || user.isSuperAdmin === true;
  
  const workspaceId = user.lastWorkspaceId ?? await workspaceRepository.getFirstForUser(user.userId);
  const [membership, subscription] = await Promise.all([
    membershipRepository.get(workspaceId, user.userId),
    subscriptionRepository.get(workspaceId),
  ]);
  
  const session = await sessionRepository.create({
    sessionId: `sess_${ulid()}`,
    userId: user.userId,
    ipAddress,
    userAgent,
    expiresAt: Math.floor((Date.now() + 30 * 24 * 3600 * 1000) / 1000),
  });
  
  const { raw: refreshToken, hash: refreshTokenHash } = generateRefreshToken();
  await sessionRepository.storeRefreshTokenHash(session.sessionId, refreshTokenHash);
  
  const accessToken = signAccessToken({
    sub: user.userId,
    ws: workspaceId,
    role: membership.role,
    tier: subscription.tier,
    sid: session.sessionId,
    ...(isSuperAdmin ? { sa: true } : {}),
  });
  
  await auditService.log({
    userId: user.userId,
    workspaceId,
    type: 'auth.login',
    metadata: { ipAddress, userAgent },
  });
  
  return {
    accessToken,
    refreshToken,
    expiresIn: 900,
    user: {
      id: user.userId,
      email: user.email,
      name: user.name,
      workspaceId,
      role: membership.role,
      tier: subscription.tier,
      isSuperAdmin,
    },
  };
}
```

## Login Controller — Sets Cookie + Returns Token

```typescript
// backend/src/features/auth/auth.controller.ts
export const authController = {
  async login(req: Request, res: Response, next: NextFunction) {
    try {
      const body = loginSchema.parse(req.body);
      const result = await authService.login(body, req.ip ?? 'unknown', req.headers['user-agent'] ?? 'unknown');
      
      res.cookie('refresh_token', result.refreshToken, buildRefreshCookieOpts());
      
      return ok(res, {
        accessToken: result.accessToken,
        expiresIn: result.expiresIn,
        user: result.user,
      });
    } catch (err) { next(err); }
  },
};

function buildRefreshCookieOpts() {
  return {
    httpOnly: true,
    secure: env.STAGE !== 'dev',
    sameSite: 'lax' as const,
    path: '/auth',
    maxAge: 30 * 24 * 3600 * 1000,
    domain: env.STAGE === 'dev' ? undefined : `.${new URL(env.APP_URL).hostname.split('.').slice(-2).join('.')}`,
  };
}
```

## Frontend Login + Role-Based Redirect

```tsx
// frontend/src/features/auth/LoginForm.tsx
'use client';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { apiClient } from '@/lib/apiClient';
import { setSession } from '@/lib/authClient';
import Typography from '@/components/Typography';

const schema = z.object({ email: z.string().email(), password: z.string().min(1) });

export default function LoginForm() {
  const router = useRouter();
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema) });
  
  const onSubmit = async (data: z.infer<typeof schema>) => {
    const result = await apiClient.post<{ accessToken: string; expiresIn: number; user: User }>('/auth/login', data);
    setSession(result.accessToken, result.expiresIn, result.user);
    
    if (result.user.isSuperAdmin) {
      router.push('/admin');
    } else {
      router.push('/dashboard');
    }
  };
  
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      <fieldset>
        <Typography as="label" variant="label" htmlFor="email">Email</Typography>
        <input id="email" {...register('email')} type="email" autoComplete="email" required />
        {errors.email && <Typography variant="caption" role="alert" className="text-red-600">{errors.email.message}</Typography>}
      </fieldset>
      <fieldset>
        <Typography as="label" variant="label" htmlFor="password">Password</Typography>
        <input id="password" {...register('password')} type="password" autoComplete="current-password" required />
      </fieldset>
      <button type="submit" disabled={isSubmitting}>Sign in</button>
    </form>
  );
}
```

## Refresh Flow with Rotation Detection

```typescript
async refresh(refreshTokenRaw: string): Promise<RefreshResult> {
  const hash = createHash('sha256').update(refreshTokenRaw).digest('hex');
  const session = await sessionRepository.getByRefreshTokenHash(hash);
  
  if (!session) throw new AuthenticationError();
  if (session.revokedAt) throw new AuthenticationError();
  if (session.expiresAt < Math.floor(Date.now() / 1000)) throw new AuthenticationError();
  
  // ROTATION DETECTION: if hash was already rotated out, this is a replay
  if (session.lastRotatedAt && session.lastRotatedAt > Date.now() - 5_000) {
    await sessionRepository.revoke(session.sessionId);
    await auditService.log({
      userId: session.userId,
      type: 'auth.token_reuse_detected',
      metadata: { sessionId: session.sessionId },
    });
    throw new AuthenticationError();
  }
  
  const { raw: newRefresh, hash: newHash } = generateRefreshToken();
  await sessionRepository.rotateRefreshToken(session.sessionId, newHash);
  
  const user = await userRepository.get(session.userId);
  const isSuperAdmin = env.SUPERADMIN_USER_IDS.includes(user.userId) || user.isSuperAdmin === true;
  const [membership, subscription] = await Promise.all([
    membershipRepository.get(user.lastWorkspaceId, user.userId),
    subscriptionRepository.get(user.lastWorkspaceId),
  ]);
  
  const accessToken = signAccessToken({
    sub: user.userId,
    ws: user.lastWorkspaceId,
    role: membership.role,
    tier: subscription.tier,
    sid: session.sessionId,
    ...(isSuperAdmin ? { sa: true } : {}),
  });
  
  return { accessToken, refreshToken: newRefresh, expiresIn: 900 };
}
```

## Logout

```typescript
async logout(sessionId: string): Promise<void> {
  await sessionRepository.revoke(sessionId);
}

// Controller
async logout(req: Request, res: Response, next: NextFunction) {
  try {
    await authService.logout(req.auth.sessionId);
    res.clearCookie('refresh_token', { path: '/auth' });
    return ok(res, { success: true });
  } catch (err) { next(err); }
}
```

## Workspace Switch

```typescript
async switchWorkspace(ctx: AuthContext, workspaceId: string): Promise<{ accessToken: string; expiresIn: number }> {
  const membership = await membershipRepository.get(workspaceId, ctx.userId);
  if (!membership) throw new AuthorizationError();
  
  const subscription = await subscriptionRepository.get(workspaceId);
  const isSuperAdmin = env.SUPERADMIN_USER_IDS.includes(ctx.userId);
  
  await userRepository.update(ctx.userId, { lastWorkspaceId: workspaceId });
  
  const accessToken = signAccessToken({
    sub: ctx.userId,
    ws: workspaceId,
    role: membership.role,
    tier: subscription.tier,
    sid: ctx.sessionId,
    ...(isSuperAdmin ? { sa: true } : {}),
  });
  
  return { accessToken, expiresIn: 900 };
}
```

Refresh token does NOT change on workspace switch — only access token claims update.

## Frontend Auth Client (Token Storage)

```typescript
// frontend/src/lib/authClient.ts
import { env } from './env';

interface User {
  id: string;
  email: string;
  name: string;
  workspaceId: string;
  role: 'owner' | 'member';
  tier: 'free' | 'solo' | 'pro' | 'team';
  isSuperAdmin: boolean;
}

let accessToken: string | null = null;
let expiresAt = 0;
let user: User | null = null;

export function setSession(token: string, expiresInSec: number, u: User): void {
  accessToken = token;
  expiresAt = Date.now() + expiresInSec * 1000;
  user = u;
}

export function getAccessToken(): string | null {
  if (!accessToken) return null;
  if (Date.now() >= expiresAt - 30_000) return null; // 30s buffer
  return accessToken;
}

export function getUser(): User | null {
  return user;
}

export function clearSession(): void {
  accessToken = null;
  expiresAt = 0;
  user = null;
}

export async function refreshAccessToken(): Promise<string | null> {
  const res = await fetch(`${env.NEXT_PUBLIC_API_URL}/auth/refresh`, {
    method: 'POST',
    credentials: 'include',
  });
  if (!res.ok) {
    clearSession();
    window.location.href = '/login';
    return null;
  }
  const json = await res.json();
  const data = json.data;
  setSession(data.accessToken, data.expiresIn, data.user ?? user!);
  return data.accessToken;
}
```

## Superadmin Middleware

```typescript
// backend/src/lambdas/api/middleware/requireSuperAdmin.ts
import type { Request, Response, NextFunction } from 'express';
import { AuthorizationError } from '@/lib/errors';

export function requireSuperAdmin(req: Request, _res: Response, next: NextFunction) {
  if (!req.auth.isSuperAdmin) {
    return next(new AuthorizationError('Superadmin required'));
  }
  next();
}
```

Use on every `/admin/*` route:

```typescript
// backend/src/lambdas/api/routes/admin.routes.ts
import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { requireSuperAdmin } from '../middleware/requireSuperAdmin';
import { adminController } from '@/features/admin/admin.controller';

export const adminRouter = Router();
adminRouter.use(authenticate);
adminRouter.use(requireSuperAdmin);

adminRouter.get('/workspaces', adminController.listWorkspaces);
adminRouter.get('/workspaces/:id', adminController.getWorkspace);
adminRouter.get('/users', adminController.listUsers);
adminRouter.get('/audit', adminController.audit);
// ...
```

## Re-Auth for Sensitive Admin Actions

```typescript
// For any admin write action, require password re-entry
async confirmPassword(ctx: AuthContext, password: string): Promise<void> {
  const user = await userRepository.get(ctx.userId);
  const valid = await argon2.verify(user.passwordHash, password);
  if (!valid) throw new AuthenticationError('Password incorrect');
}
```

Pattern in admin controller:
```typescript
async deleteWorkspace(req: Request, res: Response, next: NextFunction) {
  try {
    const { workspaceId, password } = req.body;
    await authService.confirmPassword(req.auth, password);
    await adminService.deleteWorkspace(req.auth, workspaceId);
    await auditService.log({ ...req.auth, type: 'admin.workspace_deleted', entityType: 'workspace', entityId: workspaceId });
    return noContent(res);
  } catch (err) { next(err); }
}
```

## Password Reset (3 steps)

1. **Request:** `POST /auth/forgot-password { email }` — always returns 200 (don't reveal existence). Generate `resetToken`, hash + store with 1h expiry, send email.
2. **Validate:** `GET /auth/reset-password?token=...&u=...` — page validates token via API.
3. **Set new:** `POST /auth/reset-password { token, userId, newPassword }` — verify hash, set new password, **invalidate all sessions** for that user.

## Email Verification

`GET /auth/verify-email?token=...&u=...`:
- Verify token hash matches user record
- Check not expired (24h)
- Set `emailVerified: true`, clear verify token
- Redirect to `/login?verified=true`

## Account Lockout

After 10 failed logins in 15 min for same email: set `lockedUntil` = now + 15 min. Generic error returned to attacker. Optional: email user.

## DDB Data Model

```
User
  PK: USER#<userId>           SK: PROFILE
  Attrs: email, passwordHash, name, emailVerified, isSuperAdmin, lastWorkspaceId, lockedUntil, ...

UserByEmail (sparse GSI on EMAIL#<email>)
  GSI-PK: EMAIL#<email>       GSI-SK: PROFILE

Session
  PK: USER#<userId>           SK: SESSION#<sessionId>
  Attrs: refreshTokenHash, ipAddress, userAgent, createdAt, lastUsedAt, expiresAt (TTL), revokedAt, lastRotatedAt

SessionByRefreshTokenHash (sparse GSI)
  GSI-PK: REFRESH#<hash>      GSI-SK: SESSION#<sessionId>
```

See `dynamodb-modeling` skill for GSI allocation.

## Security Non-Negotiables

1. **NEVER** log raw passwords or tokens (logger auto-redacts; see `building-backend`)
2. **NEVER** include passwords in error responses
3. **NEVER** send credentials over HTTP (HTTPS only)
4. **NEVER** allow localStorage for refresh tokens
5. **NEVER** issue JWTs without `exp` claim
6. **NEVER** trust client-supplied `userId`/`workspaceId`/`isSuperAdmin` — extract from JWT
7. **NEVER** skip rate limiting on auth endpoints
8. **ALWAYS** use argon2's constant-time `verify`
9. **ALWAYS** generate tokens with `crypto.randomBytes` (NOT Math.random)
10. **ALWAYS** hash tokens before storing
11. **ALWAYS** invalidate all sessions on password change
12. **ALWAYS** verify isSuperAdmin server-side, even though it's in JWT — env var allowlist is the source of truth

## Common Drift Points

- **Storing refresh in localStorage** — must be httpOnly cookie
- **bcrypt instead of argon2id** — locked
- **Forgetting session invalidation on password change** — security gap
- **Returning user existence on failed login** — info leak
- **Not rotating refresh tokens** — defeats half the security model
- **Trusting `workspaceId` from request body** — must come from JWT
- **JWT secret hardcoded** — Lambda env var via GH Actions
- **Long-lived access tokens** — 15 min max
- **No rate limit on /auth/refresh** — DoS risk
- **`SameSite=None` without Secure** — browsers reject
- **Client-side check of isSuperAdmin** without backend enforcement — always enforce on backend too
