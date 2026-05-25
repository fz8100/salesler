# Screen 07: Forgot Password Page

**Route:** `/forgot-password`
**Auth required:** No
**Reference in app-structure.md:** Section 1 — Auth
**Type:** Auth

## Purpose

Initiate password reset flow. Send reset email with secure token link.

## Layout

```
┌──────────────────────────────────────────────┐
│  [Logo]                                      │
├──────────────────────────────────────────────┤
│           FORM CARD                          │
│           ┌──────────────────┐               │
│           │  Reset password  │               │
│           │  Enter your email│               │
│           │  [Email input]   │               │
│           │  [Send Reset]    │               │
│           │  Back to sign in │               │
│           └──────────────────┘               │
└──────────────────────────────────────────────┘
```

## Sections

### Section 1: Form Card

**Components:**
- Heading: "Reset your password"
- Subtext: "Enter your email and we'll send you a reset link."
- **Email** input (required)
- Primary CTA: "Send Reset Link"
- Footer link: "Back to sign in" → /login

**Behavior:**

*Submit flow:*
1. POST /api/auth/forgot-password
2. **Always show success message regardless of whether email exists** (security best practice — don't reveal which emails are registered)
3. Success: "If an account exists for that email, we've sent a reset link. Check your inbox."
4. If email exists: generate reset token (single-use, 1-hour expiry), store hashed in DB, send email via SES
5. Email contains link: `https://yourapp.com/reset-password?token=[token]`

*Edge cases:*
- Multiple requests for same email: invalidate previous tokens, issue new
- Token expires in 1 hour
- Rate limit: 3 requests per email per hour, 10 per IP per hour

### Section 2: Success State

After form submission, replace form with success message:
- "Check your email"
- "We sent a password reset link to [email] (if an account exists)."
- "Didn't receive it? Check spam, or try again in 1 minute"
- "Back to sign in" link

## API Endpoints

- `POST /api/auth/forgot-password`
  - Request: `{ email }`
  - Response: `{ success: true }` (always, regardless of email existence)

## State Management

- Form state, submitting state, success state

## Notes

- Token stored hashed in DynamoDB with expiry timestamp
- After reset is used, token invalidated immediately (single-use)
- Send email even if no account exists with that address (use generic "we sent if account exists" messaging)
- Audit log: password reset requested + completed events
