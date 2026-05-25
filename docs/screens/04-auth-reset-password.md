# Screen 08: Reset Password Page

**Route:** `/reset-password?token=[token]`
**Auth required:** No (but requires valid token)
**Reference in app-structure.md:** Section 1 — Auth
**Type:** Auth

## Purpose

Complete password reset flow using token from email. Set new password.

## Layout

```
┌──────────────────────────────────────────────┐
│  [Logo]                                      │
├──────────────────────────────────────────────┤
│           FORM CARD                          │
│           ┌────────────────────────┐         │
│           │  Set a new password    │         │
│           │  [New password]        │         │
│           │  [Confirm password]    │         │
│           │  [Reset Password]      │         │
│           └────────────────────────┘         │
└──────────────────────────────────────────────┘
```

## Sections

### Section 1: Form Card

**Components:**
- Heading: "Set a new password"
- **New password** input (required, with strength meter)
- **Confirm password** input (required, must match)
- Primary CTA: "Reset Password"

**Behavior:**

*On page load:*
1. Extract token from URL query param
2. Validate token via API call (GET /api/auth/validate-reset-token?token=...)
3. If invalid/expired: show error state with "Request new link" CTA
4. If valid: show form

*Submit flow:*
1. Client validates: passwords match, min 8 chars, strength acceptable
2. POST /api/auth/reset-password with token + new password
3. On success:
   - Invalidate token
   - Update password (argon2id hash) in DB
   - Invalidate all existing refresh tokens (security: log out all devices)
   - Show success message
   - Auto-redirect to /login after 3 seconds
4. On error: show inline error

### Section 2: Error State (Invalid/Expired Token)

If token validation fails on load:
- Heading: "This link is no longer valid"
- Message: "Password reset links expire after 1 hour for security."
- CTA: "Request new reset link" → /forgot-password

### Section 3: Success State

After password reset:
- Heading: "Password updated"
- Message: "You'll be redirected to sign in shortly."
- CTA: "Sign in now" → /login
- Auto-redirect after 3 seconds

## API Endpoints

- `GET /api/auth/validate-reset-token?token=[token]` → `{ valid: bool, email?: string }`
- `POST /api/auth/reset-password`
  - Request: `{ token, newPassword }`
  - Response: `{ success: true }`
  - Errors: invalid_token, expired_token, weak_password

## State Management

- Token validation state (loading, valid, invalid)
- Form state, submitting state, success state

## Security

- Token validated server-side before allowing password change
- Single-use: token destroyed after successful reset
- Argon2id hashing for new password
- All existing sessions invalidated (force re-login everywhere)
- Send confirmation email after successful reset: "Your password was changed. If this wasn't you, contact support."

## Notes

- Audit log entry on successful password reset
- After reset, do not auto-login the user; require fresh login (security best practice)
- Show password strength meter (weak/medium/strong)
- Display password requirements before user starts typing (min 8 chars, etc.)
