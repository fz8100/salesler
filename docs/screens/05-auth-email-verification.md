# Screen 09: Email Verification Page

**Route:** `/verify-email?token=[token]`
**Auth required:** No (token-based)
**Reference in app-structure.md:** Section 1 — Auth
**Type:** Auth

## Purpose

Verify email address from the verification link sent during signup. Mark email as verified to unlock full functionality.

## Layout

```
┌──────────────────────────────────────────────┐
│  [Logo]                                      │
├──────────────────────────────────────────────┤
│           STATUS CARD                        │
│           (Loading / Success / Error)        │
└──────────────────────────────────────────────┘
```

## Sections

### Section 1: Status Card

Single section, shows one of three states:

**Loading State:**
- Spinner
- "Verifying your email..."

**Success State:**
- Checkmark icon
- Heading: "Email verified!"
- Message: "You're all set. Redirecting to your dashboard..."
- Auto-redirect to /app after 2 seconds
- Manual CTA: "Go to dashboard" → /app (or /login if not logged in)

**Error State:**
- X icon
- Heading: "Verification link invalid"
- Message: "This link has expired or already been used."
- CTA: "Resend verification email" → triggers POST /api/auth/resend-verification (requires login or email input)

## API Endpoints

- `GET /api/auth/verify-email?token=[token]`
  - Validates token, marks user email_verified = true
  - Response: `{ success: bool, email?: string }`
- `POST /api/auth/resend-verification`
  - For logged-in users: uses session email
  - For logged-out users: requires email input → generic success message

## Behavior

*On page load:*
1. Extract token from URL
2. GET /api/auth/verify-email with token
3. On success: mark user verified, show success state, auto-redirect
4. On error: show error state with resend option

*Verification email content:*
- Subject: "Verify your email for [Product]"
- Body: "Click to verify your email. This link expires in 24 hours."
- Link: `https://yourapp.com/verify-email?token=[token]`

## State Management

- Page load state (loading)
- Result state (success / error)

## Notes

- Email verification token: 24-hour expiry, single-use
- After verification, update user record + send welcome email
- Some app features can be gated until email_verified = true (e.g., workspace creation, billing)
- In-app banner appears for unverified users with "Resend verification" link
- Audit log entry on successful verification
