# Screen 06: Login Page

**Route:** `/login`
**Auth required:** No
**Reference in app-structure.md:** Section 1 — Auth
**Type:** Auth

## Purpose

Authenticate returning users. Minimal friction. Recovery options visible.

## Layout

```
┌──────────────────────────────────────────────┐
│  [Logo]                                      │
├──────────────────────────────────────────────┤
│                                              │
│           LOGIN FORM CARD                    │
│           ┌──────────────────┐               │
│           │  Welcome back    │               │
│           │  [Email input]   │               │
│           │  [Password input]│               │
│           │  [Forgot pwd?]   │               │
│           │  [Sign In button]│               │
│           │  Or continue with│               │
│           │  [Sign in with G]│               │
│           │  No account?     │               │
│           │  Sign up         │               │
│           └──────────────────┘               │
└──────────────────────────────────────────────┘
```

## Sections

### Section 1: Header

**Components:**
- Logo (links to /)

### Section 2: Login Form Card

**Components:**
- Heading: "Welcome back"
- Form fields:
  - **Email** (input, required)
  - **Password** (input, required, with show/hide toggle)
- "Forgot password?" link → /forgot-password (positioned right side, small)
- Primary CTA: "Sign In"
- Divider: "or"
- Secondary: "Continue with Google"
- Footer link: "Don't have an account? Sign up" → /signup
- Optional: "Remember me" checkbox (controls refresh token lifetime: 7 days vs 30 days)

**Behavior:**

*Submit flow:*
1. Client validates non-empty inputs
2. POST /api/auth/login
3. On success:
   - Receive accessToken + refreshToken
   - Server sets httpOnly cookie for refresh token
   - Client stores accessToken in memory
   - Redirect to /app or to original requested URL (if redirected from protected route)
4. On error: show clear message
   - Invalid credentials: "Email or password is incorrect"
   - Account locked: "Account locked due to too many attempts. Try again in N minutes."
   - Unverified email: prompt to resend verification (with link)

*Google OAuth flow:*
- Same as signup, but matches existing user by email
- If no user exists: create one (signup flow)
- If user exists with different auth method: link Google to existing account

*Failed attempt handling:*
- 5 failed attempts within 15 minutes → account locked for 15 minutes
- Show countdown timer
- Send security alert email after lockout

## API Endpoints

- `POST /api/auth/login`
  - Request: `{ email, password, rememberMe? }`
  - Response: `{ user, accessToken }` + sets httpOnly refresh token cookie
  - Errors: `{ error: 'invalid_credentials' | 'account_locked' | 'email_unverified' }`
- `POST /api/auth/google` — Google OAuth
- `POST /api/auth/resend-verification` — { email } → sends new verification email

## State Management

- Form state (controlled inputs)
- Submitting state
- Error state
- Lockout countdown timer (if applicable)

## Loading / Empty / Error States

- Submitting: button spinner
- Error: banner above form with specific message
- Lockout: button disabled with countdown ("Try again in 12:34")

## Mobile / PWA Adaptations

- Full-width form
- Auto-focus email field on load
- "Remember me" checkbox above sign-in button

## Security

- HTTPS only
- CSRF protection
- Rate limit: 10 login attempts per IP per hour
- Lockout after 5 failed attempts (per email, 15 min)
- Notify user of new device/location login (V2)
- Refresh token rotation on every refresh
- Audit log entry on successful login

## Notes

- After login, redirect to:
  - Original requested URL if redirected from protected route
  - /app (dashboard) otherwise
- If email unverified, show banner inside app prompting verification
- Remember me extends refresh token lifetime; default is 30 days
- Track login source (IP, user agent) in audit log
