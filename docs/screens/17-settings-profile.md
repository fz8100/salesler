# Screen 17: Settings — Profile

**Route:** `/settings/profile`
**Auth required:** Yes
**Reference in app-structure.md:** Section 3.12
**Type:** App (settings)

## Purpose

Personal user settings: identity, password, preferences, notifications.

## Layout

Settings pages share a common shell with a left sidebar for sub-navigation.

```
┌──────────────────────────────────────────────────────────────┐
│ [Side Nav]   SETTINGS                                        │
│              ┌────────────────┬──────────────────────────┐  │
│              │ SETTINGS NAV   │ PROFILE                  │  │
│              │                │                          │  │
│              │ ● Profile      │ Avatar                   │  │
│              │ ○ Workspace    │ Name                     │  │
│              │ ○ Team         │ Email                    │  │
│              │ ○ Integrations │ Time zone                │  │
│              │ ○ Billing      │ Email signature          │  │
│              │                │ Password                 │  │
│              │                │ 2FA                      │  │
│              │                │ Notifications            │  │
│              │                │ Delete account           │  │
│              └────────────────┴──────────────────────────┘  │
└──────────────────────────────────────────────────────────────┘
```

## Sections

### Section 1: Settings Sub-Nav (Left)

**Components:**
- Vertical menu of settings categories:
  - Profile (current)
  - Workspace
  - Team (Team tier only)
  - Integrations
  - Billing
- Active item highlighted
- Click → navigates to corresponding settings page

### Section 2: Avatar

**Components:**
- Current avatar (large, ~120px)
- Initials fallback if no avatar
- "Upload photo" button → file picker
- "Remove" button (if avatar set)

**Behavior:**
- Accepts JPG, PNG, max 5MB
- Crops to square automatically
- Uploads to S3 via signed URL
- Updates immediately across app

**API:**
- `POST /api/user/avatar` — upload
- `DELETE /api/user/avatar` — remove

### Section 3: Name

**Components:**
- First Name input
- Last Name input
- "Save" button (or auto-save on blur)

**Behavior:**
- Validation: 1-50 chars each
- Auto-save on blur with 500ms debounce
- Updates across app (mentions, activity, signatures)

**API:**
- `PATCH /api/user/profile`

### Section 4: Email Address

**Components:**
- Current email displayed (large, monospace)
- "Change email" button → reveals change flow
- Verification status badge: ✓ Verified / ⚠ Unverified

**Change email flow:**
- New email input
- Current password input (security confirmation)
- "Send verification" button
- Sends verification email to new address
- Old email still active until new one verified
- After verify: old email replaced, security alert sent to old

**API:**
- `POST /api/user/change-email` — initiates change
- `POST /api/user/verify-new-email` — completes change with token

### Section 5: Time Zone

**Components:**
- Dropdown of time zones (e.g., "America/New_York (EST/EDT)")
- Auto-detected default from browser
- Used for: daily brief generation time, date displays, calendar sync

**API:**
- `PATCH /api/user/profile` — { timezone }

### Section 6: Email Signature

**Components:**
- Heading: "Email Signature"
- Sub: "Appended to emails sent from your connected account"
- Textarea (multi-line, plain text or HTML in V2)
- Preview below: "Your email will end with:"
- "Use template" button → opens template picker
- "Save" button (or auto-save)

**Behavior:**
- Max 500 chars
- Used when replies sent through app (Inbox)
- HTML rendering in V2

### Section 7: Password

**Components:**
- "Change Password" button → reveals change form
- Form fields:
  - Current password
  - New password (with strength meter)
  - Confirm new password
- "Update Password" button

**Behavior:**
- Validates current password server-side
- New password: min 8 chars, strength check
- On success: invalidates all other sessions (logs out other devices)
- Sends security alert email

**API:**
- `POST /api/user/change-password`

### Section 8: Two-Factor Authentication (V2)

**Components:**
- Status indicator: Enabled / Disabled
- "Enable 2FA" button → setup flow
- Setup: scan QR with authenticator app + enter code + save backup codes

**Note:** Deferred to V2. Show "Coming soon" placeholder in v1.

### Section 9: Notifications

**Components:**
- Section heading: "Notification Preferences"
- Toggle list:

**Email notifications:**
- ☑ Daily brief email (default on)
- ☑ Proposal viewed by customer
- ☑ Proposal accepted
- ☐ Proposal rejected
- ☐ New activity on my deals (digest, hourly)
- ☑ Weekly summary
- ☐ Marketing emails

**In-app notifications:**
- ☑ Proposal events
- ☑ Deal stage changes
- ☑ Team mentions
- ☑ Integration errors

**Push notifications (V2):**
- Browser/PWA push toggles per type

**Behavior:**
- Each toggle saves immediately
- Master toggle: "Pause all email notifications for 24h / 7d / until I re-enable"

**API:**
- `PATCH /api/user/notifications` — { preferences }

### Section 10: Connected Devices (V2)

List of active sessions:
- Device name (User-Agent based)
- IP/location
- Last active
- "Sign out" button per session
- "Sign out all other devices" button

### Section 11: Delete Account

**Components:**
- Section at very bottom, visually separated (red border or warning style)
- Heading: "Danger Zone"
- "Delete my account" button (red)

**Delete flow:**
- Modal: "This will permanently delete your account, all your data, and cancel any active subscriptions."
- Requirements:
  - Type your email to confirm
  - Type "DELETE" to confirm
  - Enter password
- "Permanently Delete" button (destructive)

**Behavior:**
- Soft-delete account (30-day recovery window)
- Cancels Dodo subscription
- Removes from any workspaces (if Owner, transfer ownership first OR delete workspace)
- Sends confirmation email
- Audit log entry

**API:**
- `POST /api/user/delete-account`

## Save Behavior

Most fields auto-save with 500ms debounce after blur or change.
- Save indicator (small "Saving..." → "Saved ✓" near each field)
- Failed saves: error toast + retry

## Empty / Loading / Error States

- Initial load: skeleton for each section
- Save errors: inline error message under affected field
- Network errors: persistent banner "Connection issue — changes may not save"

## API Endpoints Summary

- `GET /api/user/profile` — load all profile data
- `PATCH /api/user/profile` — partial update
- `POST /api/user/avatar`
- `DELETE /api/user/avatar`
- `POST /api/user/change-email`
- `POST /api/user/verify-new-email`
- `POST /api/user/change-password`
- `PATCH /api/user/notifications`
- `POST /api/user/delete-account`

## State Management

- Form state per section
- Auto-save state machine per field
- Modal states for change flows (email, password, delete)

## Mobile / PWA Adaptations

- Settings sub-nav becomes top horizontal scroll OR collapsible drawer
- Each section: full-width form
- Modals full-screen on mobile

## Security

- Password change requires current password
- Email change requires password + email verification
- Delete account requires multiple confirmations
- Sensitive actions log to audit trail
- Email sent for: password change, email change, 2FA enable/disable, account deletion

## Notes

- Don't show all sections collapsed by default — show expanded for discoverability
- Keep destructive actions at the bottom and visually distinct
- "Export my data" button (V2 — GDPR compliance)
- "Backup codes" for 2FA (V2)
- Single sign-on / SAML (V3+, enterprise feature)
