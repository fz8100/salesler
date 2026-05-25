# Screen 05: Signup Page

**Route:** `/signup`
**Auth required:** No
**Reference in app-structure.md:** Section 1 — Marketing site / Auth
**Type:** Auth

## Purpose

Convert visitor to registered user with minimum friction. 3 fields only: name, email, password. Tier preselected from query param.

## Layout

```
┌──────────────────────────────────────────────┐
│  [Logo]                                      │
├──────────────────────────────────────────────┤
│                                              │
│           SIGNUP FORM CARD                   │
│           ┌──────────────────┐               │
│           │  Heading         │               │
│           │  Sub             │               │
│           │  [Name input]    │               │
│           │  [Email input]   │               │
│           │  [Password input]│               │
│           │  [Sign Up button]│               │
│           │  Or continue with│               │
│           │  [Sign in with G]│               │
│           │  Already have... │               │
│           └──────────────────┘               │
│                                              │
│           TRUST STRIP                        │
└──────────────────────────────────────────────┘
```

## Sections

### Section 1: Header

**Components:**
- Logo (links to /)
- Minimal — no full nav (reduces exit options)

### Section 2: Signup Form Card

**Components:**
- Heading: "Start your founder sales OS" (or tier-specific: "Start your Pro trial")
- Subheading: "Free for 14 days. No credit card required."
- If tier preselected via query param: show "You selected: Pro plan" badge with edit link
- Form fields:
  - **Name** (text input, required, single field for full name)
  - **Email** (email input, required, validated)
  - **Password** (password input, required, min 8 chars, strength indicator)
- Primary CTA: "Create Account"
- Divider: "or"
- Secondary: "Continue with Google" (Google OAuth for identity, not Gmail scopes)
- Footer link: "Already have an account? Sign in" → /login
- Terms: "By signing up you agree to our Terms and Privacy Policy" (links)

**Behavior:**

*Form validation (client + server):*
- Name: 1-100 chars, no script tags
- Email: valid email format, not already registered
- Password: min 8 chars, recommend 12+, must include letter + number
- Real-time validation on blur
- Password strength meter (weak/medium/strong)

*Submit flow:*
1. Client validates inputs
2. POST /api/auth/signup
3. On success: redirect to /onboarding (with tier query param if present)
4. On error: inline message under affected field
5. Server creates user record with email_verified = false
6. Server sends verification email via SES
7. User can use product but with verification banner until email verified

*Google OAuth flow:*
1. Click "Continue with Google" → redirect to Google OAuth (basic identity scope only)
2. On return: create user with email_verified = true (Google has verified)
3. Skip password creation, mark Google-linked
4. Redirect to /onboarding

### Section 3: Trust Strip

**Components:**
- Below form: small text/icons:
  - "🔒 Bank-level encryption"
  - "🚫 No credit card required"
  - "✓ Cancel anytime"

## API Endpoints

- `POST /api/auth/signup`
  - Request: `{ name, email, password, tier? }`
  - Response: `{ user, accessToken, refreshToken }` (sets httpOnly cookies)
  - Errors: `{ field, message }`
- `GET /api/auth/google` — initiates Google OAuth
- `GET /api/auth/google/callback` — handles OAuth callback
- `POST /api/auth/check-email` — { email } → { exists: bool } (for early validation)

## State Management

- Form state (controlled inputs)
- Validation errors per field
- Submitting state (loading button)
- Server error state

## Loading / Empty / Error States

- Submit button: shows spinner during submission
- Field errors: red border + message below field
- Server errors: banner at top of form (e.g., "Email already exists. Sign in?")
- Network error: "Connection issue — please retry"

## Mobile / PWA Adaptations

- Form takes full width
- Larger touch targets on buttons
- Auto-advance keyboard (next field on enter)
- Show/hide password toggle

## Security

- HTTPS only
- CSRF token in form
- Rate limit: 5 signups per IP per hour
- Honeypot field (hidden) to catch bots
- Argon2id password hashing (server-side)
- Email verification required for some actions (workspace creation, billing)

## Accessibility

- All inputs have proper labels
- Form errors announced via aria-live
- Keyboard navigation: tab order Name → Email → Password → Submit → Google → Sign in link
- Password visibility toggle has aria-label

## Notes

- Tier preselection passed via query param: `/signup?tier=pro&billing=annual`
- On signup, create user + default workspace + default pipeline stages
- Track signup source (referrer, UTM params) in user record
- After signup, send welcome email via SES + email verification link
- Don't auto-redirect on Google OAuth error — show clear error message
