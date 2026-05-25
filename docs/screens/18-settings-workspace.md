# Screen 18: Settings — Workspace

**Route:** `/settings/workspace`
**Auth required:** Yes (Owner only for most actions)
**Reference in app-structure.md:** Section 3.13
**Type:** App (settings)

## Purpose

Workspace-level settings: branding, pipeline configuration, defaults. Settings here affect all users in the workspace.

## Layout

Same shell as Profile (Screen 17) with sub-nav. Workspace content on the right.

```
┌────────────────┬──────────────────────────────────────┐
│ Settings Nav   │ WORKSPACE                            │
│ ○ Profile      │                                      │
│ ● Workspace    │ Workspace Identity                   │
│ ○ Team         │ Pipeline Stages                      │
│ ○ Integrations │ Deal Defaults                        │
│ ○ Billing      │ Brand Voice (AI tuning)              │
│                │ Default Terms                        │
│                │ Workspace Switching                  │
│                │ Delete Workspace                     │
└────────────────┴──────────────────────────────────────┘
```

## Sections

### Section 1: Workspace Identity

**Components:**
- **Workspace name** input (e.g., "Acme Studios")
- **Workspace logo** uploader (large preview, recommended 256x256)
- **Workspace URL slug** (read-only, used in shareable links e.g. `/p/[workspace-slug]/[proposal-token]`)
- **Workspace ID** (read-only, for support/debugging, with copy button)

**Behavior:**
- Name change: 1-100 chars, auto-save on blur
- Logo: JPG/PNG, max 5MB, square crop preview
- Logo used in: proposals (cover), email signatures (optional), public proposal viewer
- Slug auto-generated from name, only editable by Owner

**Permission:** Owner only

**API:**
- `PATCH /api/workspace` — name, slug
- `POST /api/workspace/logo`
- `DELETE /api/workspace/logo`

### Section 2: Pipeline Stages

**Purpose:** Customize the deal pipeline stages.

**Components:**
- Heading: "Pipeline Stages"
- Sub: "Customize the stages deals move through. Drag to reorder."
- List of stages (drag-and-drop):
  - Each stage: color picker, name (editable), deal count badge, options menu
  - Default stages: New, Qualified, Proposal, Negotiation, Closed Won, Closed Lost
- "+ Add Stage" button
- Reset to defaults button

**Per-stage actions:**
- Rename (inline edit)
- Change color
- Reorder (drag handle)
- Delete (only if 0 deals in stage; else: prompt to move deals first)

**Special stages:**
- "Closed Won" and "Closed Lost" are terminal — locked at end of pipeline
- Cannot be deleted (only renamed)
- Affect win rate calculation

**Behavior:**
- Reorder triggers global pipeline update
- Color choices preset palette (8-12 colors)
- Max 10 stages

**Permission:** Owner only

**API:**
- `GET /api/workspace/stages`
- `POST /api/workspace/stages` — create
- `PATCH /api/workspace/stages/[id]` — update
- `DELETE /api/workspace/stages/[id]`
- `POST /api/workspace/stages/reorder` — { stageIds: ordered array }

### Section 3: Deal Defaults

**Components:**
- **Default deal close date period**: dropdown (30/60/90 days from creation)
- **Default deal value**: optional fallback when not entered
- **Default deal owner**: dropdown of team members (Team tier)
- **Default tags applied to new deals**: tag input
- **Auto-snooze inactive deals after**: dropdown (Never, 30d, 60d, 90d)

**Behavior:**
- Applies only to newly created deals
- Auto-save on change

**API:**
- `PATCH /api/workspace/defaults`

### Section 4: Brand Voice (AI Tuning)

**Purpose:** Tell AI how your workspace writes so proposals/emails sound like you.

**Components:**
- Heading: "Brand Voice"
- Sub: "Help AI write in your style. Used for proposals, follow-ups, and emails."
- **Tone selector**: Professional | Friendly | Direct | Detailed | Custom (with input)
- **Sample writing** (optional textarea, ~500 chars):
  - "Paste a sample email or proposal that sounds like your voice"
  - Used as few-shot example in AI prompts
- **Industry/Context** (optional input):
  - "We're a SaaS company selling to B2B founders"
  - Helps AI tailor language

**Behavior:**
- Settings used in AI prompt prefix for all generations
- Brand voice applied via prompt caching for cost efficiency
- Preview button: "✨ Preview voice" — generates a sample paragraph

**API:**
- `PATCH /api/workspace/brand-voice`
- `POST /api/workspace/preview-voice` — generates sample

### Section 5: Default Proposal Terms

**Components:**
- Heading: "Default Proposal Terms"
- Sub: "Auto-fills the Terms section when creating new proposals."
- Large textarea (rich text in V2)
- Pre-populated with template starter text
- "Reset to template" button

**Behavior:**
- Saved per workspace
- Used as default Terms section content for all new proposals
- Editable per-proposal in editor

**API:**
- `PATCH /api/workspace/default-terms`

### Section 6: Currency & Locale

**Components:**
- Currency: dropdown (USD locked in v1, others V2)
- Date format: MM/DD/YYYY | DD/MM/YYYY | YYYY-MM-DD
- Number format: 1,234.56 | 1.234,56 | 1 234,56

**Behavior:**
- Affects display across app (proposals, deal values, dates)

### Section 7: Workspace Switching

**Components:**
- Heading: "Your Workspaces"
- List of workspaces user belongs to:
  - Workspace logo + name
  - Role (Owner / Member)
  - Switch button (or "Current" indicator)
  - Leave workspace button (Member only)
- "+ Create New Workspace" button (subject to plan limits)

**Behavior:**
- Switching workspace: refreshes app context, loads new workspace data
- Leaving: confirmation modal, removes user from workspace (data stays)
- Owner can't leave without transferring ownership first

**API:**
- `GET /api/user/workspaces` — list user's workspaces
- `POST /api/workspace/switch` — { workspaceId }
- `POST /api/workspace/leave`
- `POST /api/workspace/create` — new workspace

### Section 8: Workspace Members Preview

(Brief preview here; full management in Settings → Team)

**Components:**
- Avatar stack of all members
- Member count
- "Manage team" link → /settings/team

### Section 9: Delete Workspace

**Components:**
- Visually separated (Danger Zone)
- "Delete Workspace" button (red)

**Delete flow:**
- Modal: "This permanently deletes [workspace name] and all its data. This cannot be undone."
- Confirm by typing workspace name
- Confirm password
- "Delete Permanently" button

**Behavior:**
- Owner only
- Cancels associated subscription
- Removes all members (notified by email)
- Soft-delete with 30-day recovery window
- All deals, proposals, contacts deleted

**API:**
- `DELETE /api/workspace`

## Permissions

| Action | Owner | Member |
|---|:-:|:-:|
| Edit name/logo | ✓ | ✗ |
| Manage stages | ✓ | ✗ |
| Edit defaults | ✓ | ✓ (some) |
| Edit brand voice | ✓ | ✓ |
| Edit default terms | ✓ | ✓ |
| Switch workspace | ✓ | ✓ |
| Leave workspace | ✗ (transfer first) | ✓ |
| Delete workspace | ✓ | ✗ |

Members see read-only versions of Owner-only sections.

## Save Behavior

- Inline auto-save on blur/change (500ms debounce)
- "Saved ✓" indicator per section
- Destructive actions require explicit confirmation

## Empty / Loading / Error States

- Loading: skeleton sections
- Save errors: inline messages
- Permission errors: read-only with tooltip explanation

## API Endpoints Summary

- `GET /api/workspace` — load workspace settings
- `PATCH /api/workspace`
- `POST /api/workspace/logo`
- `DELETE /api/workspace/logo`
- `GET /api/workspace/stages`
- `POST /api/workspace/stages`
- `PATCH /api/workspace/stages/[id]`
- `DELETE /api/workspace/stages/[id]`
- `POST /api/workspace/stages/reorder`
- `PATCH /api/workspace/defaults`
- `PATCH /api/workspace/brand-voice`
- `POST /api/workspace/preview-voice`
- `PATCH /api/workspace/default-terms`
- `GET /api/user/workspaces`
- `POST /api/workspace/switch`
- `POST /api/workspace/leave`
- `POST /api/workspace/create`
- `DELETE /api/workspace`

## State Management

- Workspace data cached, invalidated on update
- Stage list reorder optimistic
- Save state per section

## Mobile / PWA Adaptations

- Sub-nav becomes top scroll
- Each section: full-width
- Stage drag: long-press to initiate
- Logo upload: camera/gallery picker on mobile

## Notes

- Brand voice is a key differentiator — make it visible and easy to set during onboarding
- "Workspace templates" (V2): start a new workspace from a template (e.g., "Freelance Designer", "B2B SaaS")
- Domain verification for shareable proposal links (V2): use custom subdomain
- White-label proposals (V3+): full custom branding on shared proposals
- Workspace plan: actual plan (Free/Solo/Pro/Team) lives in Billing settings (Screen 21)
