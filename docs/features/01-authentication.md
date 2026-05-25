# Feature: Authentication System

**Category:** Auth & Foundation
**Tier availability:** All tiers (Free, Solo, Pro, Team)
**Status:** v1
**Build sprint:** Sprint 1
**Related screens:** Screen 01 (Signup), 02 (Login), 03 (Forgot Password), 04 (Reset Password), 05 (Email Verification)
**Dependencies:** AWS SES (email sending), DynamoDB (user storage), AWS KMS (encryption)

---

## Overview

Email/password and Google OAuth authentication for users. JWT-based session tokens with rotation. Email verification, password reset, account lockout, and audit logging. Designed for security-first founders who reuse Opsler-proven patterns.

## Goals

- **Business:** Frictionless signup → 70%+ completion rate; secure enough for paying customers to trust with sales data
- **User:** Sign up in <30 seconds, sign in in <5 seconds, recover password without contacting support
- **Differentiation:** No magic links (which fail in corporate email systems); no required phone numbers

## User Stories

- As a new user, I want to sign up with email + password OR Google so I can start using the product immediately
- As a returning user, I want to sign in and stay signed in for 30 days without re-authenticating
- As a forgetful user, I want to reset my password via email if I lose it
- As a security-conscious user, I want to be notified if someone else tries to access my account
- As a developer, I want auth state available everywhere via a single hook/provider

## Detailed Behavior

### Signup Flow
1. User provides: name, email, password (min 8 chars)
2. Server validates uniqueness of email, hashes password with **argon2id** (memory=64MB, iterations=3, parallelism=4)
3. Creates user record with `email_verified=false`
4. Creates default workspace (name: "[FirstName]'s Workspace") with user as Owner
5. Generates verification token (24h expiry), sends via SES
6. Issues access token (15min) + refresh token (30d, stored in httpOnly cookie)
7. Returns user object, redirects to `/onboarding`

### Login Flow
1. User submits email + password
2. Server validates credentials (argon2 verify)
3. Checks account lockout state (>5 failures in 15min → 15min lockout)
4. Issues new access + refresh token pair
5. Records login event in audit log (IP, user agent, timestamp)
6. Redirects to `/app` or original requested URL

### Google OAuth Flow
1. User clicks "Continue with Google" → redirect to Google
2. Google returns with auth code → server exchanges for tokens
3. If email matches existing user: link Google, sign in
4. If new user: create account with `email_verified=true`
5. Same token issuance as email login

### Password Reset Flow
1. User enters email on `/forgot-password`
2. Server generates token (32-char base64, hashed in DB, 1h expiry)
3. Sends reset email (returns generic success regardless of email existence)
4. User clicks link → `/reset-password?token=[token]`
5. Server validates token (single-use, not expired)
6. User sets new password (argon2 hashed)
7. **All existing refresh tokens invalidated** (force logout everywhere)
8. Sends confirmation email
9. Redirects to login

### Token Rotation
- Access token: 15-minute JWT signed with HS256 (workspace_id, user_id, role in payload)
- Refresh token: 30-day random 64-char token stored hashed in DynamoDB
- On API call with expired access token: client sends refresh token → server issues new access token + rotates refresh token
- Refresh token rotation prevents replay attacks

### Email Verification
- Required for: workspace creation (beyond default), billing changes, sensitive ops
- Banner shown in app until verified
- Token expires in 24h, single-use
- Resend allowed (rate limited: 3/hour)

## Acceptance Criteria

### Signup
- [ ] Email validated server-side (RFC 5322); rejects malformed
- [ ] Duplicate email returns clear error: "Email already registered"
- [ ] Password min 8 chars enforced; strength meter shown to user
- [ ] Argon2id hashing used (verify with bcrypt-style comparison)
- [ ] User record created with `email_verified=false`
- [ ] Default workspace created and user assigned as Owner
- [ ] Verification email sent within 30 seconds via SES
- [ ] Access token returned (15min expiry)
- [ ] Refresh token set as httpOnly, Secure, SameSite=Lax cookie
- [ ] Redirects to `/onboarding` on success
- [ ] Rate limit: 5 signups per IP per hour
- [ ] Honeypot field rejects bots

### Login
- [ ] Wrong password shows: "Email or password is incorrect" (no email enumeration)
- [ ] 5 failures in 15min triggers 15-min lockout with countdown
- [ ] Unverified user can still log in but sees verification banner
- [ ] "Remember me" extends refresh token to 30d (default 7d)
- [ ] Audit log entry created: user_id, IP, user_agent, timestamp
- [ ] Redirects to originally requested URL if redirected from protected route

### Google OAuth
- [ ] Existing user matched by email
- [ ] New user gets `email_verified=true` automatically
- [ ] If user already has password account, Google login links the two (no duplicate accounts)
- [ ] OAuth state parameter validated (CSRF protection)
- [ ] Errors from Google (denied, etc.) show clear message + fallback to password login

### Password Reset
- [ ] `/forgot-password` always returns success (no email enumeration)
- [ ] Token stored hashed in DB with 1h expiry
- [ ] Token is single-use (invalidated immediately after reset)
- [ ] Multiple reset requests for same email invalidate previous tokens
- [ ] After reset: all existing refresh tokens invalidated globally
- [ ] Confirmation email sent: "Your password was changed"
- [ ] Rate limit: 3 reset requests per email per hour

### Email Verification
- [ ] Verification link expires after 24h
- [ ] Token single-use
- [ ] After verification: user can access gated features (workspace creation, billing)
- [ ] Resend email button rate-limited (3/hour)
- [ ] Banner persists in app until verified

### Token Management
- [ ] Access tokens expire after exactly 15 minutes
- [ ] Refresh tokens rotate on every use
- [ ] Old refresh tokens marked invalid in DB after rotation
- [ ] Refresh token httpOnly cookie not accessible via JavaScript
- [ ] CSRF token required for state-changing requests

### Security
- [ ] All auth endpoints over HTTPS only
- [ ] No passwords in logs
- [ ] No tokens in URL fragments (always headers or cookies)
- [ ] Failed login attempts logged with IP for monitoring
- [ ] Suspicious activity (login from new country) triggers email alert (V1.5)

## API Contracts

```
POST /api/auth/signup
Request:  { name, email, password, tier? }
Response: { user: {id, email, name, workspaceId, emailVerified}, accessToken }
          Sets-Cookie: refresh_token=...; HttpOnly; Secure; Max-Age=2592000
Errors:   400 { code: 'email_exists' | 'weak_password' | 'invalid_email' }
          429 { code: 'rate_limited' }

POST /api/auth/login
Request:  { email, password, rememberMe? }
Response: { user, accessToken } + refresh cookie
Errors:   401 { code: 'invalid_credentials' | 'account_locked' | 'lockout_until: timestamp' }

POST /api/auth/refresh
Request:  (refresh token from cookie)
Response: { accessToken } + rotated refresh cookie
Errors:   401 { code: 'refresh_invalid' }

POST /api/auth/logout
Response: 200 + clears refresh cookie + invalidates refresh token in DB

POST /api/auth/forgot-password
Request:  { email }
Response: { success: true }  (always, regardless of email existence)
Rate-limit: 3 per email per hour, 10 per IP per hour

POST /api/auth/reset-password
Request:  { token, newPassword }
Response: { success: true }
Errors:   400 { code: 'token_invalid' | 'token_expired' | 'weak_password' }

GET /api/auth/verify-email?token=[token]
Response: { success: true, email }
Errors:   400 { code: 'token_invalid' | 'token_expired' }

POST /api/auth/resend-verification
Request:  { email? }   (uses session email if logged in)
Response: { success: true }

GET /api/auth/google
Response: 302 redirect to Google OAuth

GET /api/auth/google/callback?code=&state=
Response: 302 to /onboarding (new user) or /app (existing) + tokens

POST /api/user/change-password
Request:  { currentPassword, newPassword }
Response: { success: true } + all sessions invalidated
Errors:   401 { code: 'wrong_current_password' }
```

## Data Model

```
User
PK: USER#[userId]
SK: PROFILE
Attributes:
  - email (unique, indexed via GSI1)
  - emailNormalized (lowercase, for case-insensitive lookup)
  - passwordHash (argon2id, null if Google-only)
  - googleId (null if not linked)
  - firstName, lastName
  - emailVerified (bool)
  - emailVerifiedAt (timestamp)
  - createdAt, updatedAt
  - lastLoginAt
  - timezone, locale
  - currentWorkspaceId
GSI1: PK=EMAIL#[normalized], SK=USER#[id] — email lookup

RefreshToken
PK: USER#[userId]
SK: REFRESH#[tokenHash]
Attributes:
  - tokenHash (sha256 of token)
  - issuedAt, expiresAt
  - lastUsedAt
  - userAgent, ipAddress
  - rotatedTo: refresh#[newTokenHash]  (set when rotated, blocks reuse)
TTL: expiresAt

VerificationToken / ResetToken
PK: TOKEN#[tokenHash]
SK: META
Attributes:
  - type: 'verify' | 'reset' | 'invite'
  - userId
  - expiresAt
  - usedAt (null until consumed)
TTL: expiresAt + 7d (keep for audit briefly)

AuditLog
PK: USER#[userId]
SK: AUDIT#[timestamp]#[eventId]
Attributes:
  - event: 'login' | 'login_failed' | 'password_changed' | ...
  - ip, userAgent, metadata
```

## Edge Cases

- **User signs up with email that already has Google-only account:** Show error "An account exists with this email. Sign in with Google." with deep link to Google OAuth
- **User clicks expired reset link:** Show error page with "Request new link" CTA (not auto-redirect)
- **User tries to reuse old refresh token after rotation:** All user sessions invalidated as security precaution; user must re-login (treats as potential token theft)
- **Account lockout while user trying legitimate login:** Show countdown timer with exact unlock time; send email if not already sent in last hour
- **User changes email then realizes mistake:** Old email still receives final notification; new email needs verification before fully replacing
- **User deletes account then signs up with same email:** Soft-deleted accounts hold email for 30d; show "This email was recently deleted. Try again after [date] or contact support."
- **Two devices both refresh at same time:** Only one rotation succeeds, other gets 401 and must re-login

## Testing Steps

### Test 1: Happy Path Signup → Verify → Login
1. POST /api/auth/signup with valid email + password
2. Verify: user created with `emailVerified=false`, workspace created, tokens returned
3. Check email inbox for verification email
4. GET /api/auth/verify-email?token=[token from email]
5. Verify: `emailVerified=true`, banner removed in app
6. Logout, then login with same credentials
7. Verify: successful login, tokens rotated

### Test 2: Brute Force Protection
1. POST /api/auth/login with wrong password 5 times in 15 min
2. Verify: 6th attempt returns 401 with lockout_until timestamp
3. Wait 16 min, retry with correct password
4. Verify: login succeeds, lockout cleared

### Test 3: Password Reset Flow
1. POST /api/auth/forgot-password with registered email
2. Verify: 200 success response, reset email sent
3. POST /api/auth/forgot-password with unregistered email
4. Verify: same 200 success response (no enumeration)
5. Click link in email → POST /api/auth/reset-password with new password
6. Verify: success, old refresh tokens invalidated
7. Try to login on previously-logged-in device → 401, must re-login
8. Try to reuse reset token → 400 token_invalid

### Test 4: Google OAuth Account Linking
1. Sign up with email+password
2. Sign out, click "Continue with Google" with same email
3. Verify: matched to existing account, `googleId` field set, signed in
4. Sign out, try password login
5. Verify: still works (both auth methods active)

### Test 5: Refresh Token Rotation Security
1. Login, copy refresh token cookie
2. Make authenticated request → token rotated to new value
3. Try to use OLD refresh token
4. Verify: 401 + all user sessions invalidated as security response

### Test 6: Email Verification Required for Sensitive Ops
1. Sign up (don't verify email)
2. Try to access /settings/billing or create proposal
3. Verify: blocked with "Please verify your email first" + resend link

## Performance Targets

- Signup completes within 1.5s (including SES send)
- Login completes within 800ms
- Token refresh completes within 200ms (this happens frequently)
- Password reset email delivered within 30s via SES

## Out of Scope (v2+)

- 2FA / TOTP authenticator app support (v2)
- Backup codes (v2)
- SSO / SAML for enterprise (v3+)
- WebAuthn / passkey support (v2)
- Phone number as second factor (v3+)
- Per-device session management UI (v2)
- "Trust this device" for 2FA bypass (v2)
- Magic links (intentionally skipped — too many corporate email failures)

## Notes

- **Reuse from Opsler:** JWT signing logic, argon2 wrapper, refresh token rotation pattern. Don't rebuild — port it.
- **Argon2id parameters:** start with memory=64MB, iterations=3, parallelism=4. Tune up if Lambda cold starts allow.
- **DynamoDB email uniqueness:** use a conditional write on GSI1 — `PK=EMAIL#[normalized]` must not exist
- **Session storage:** access tokens in memory only (NOT localStorage), refresh tokens in httpOnly cookie
- **Audit log volume:** can grow large; consider TTL of 1 year for non-critical events, infinite for password changes / account deletes
- **Test argon2id on Lambda:** memory parameter affects cold start time. Benchmark before production.
- **Email templates:** create SES templates for: welcome, verify_email, password_changed, password_reset, account_locked
