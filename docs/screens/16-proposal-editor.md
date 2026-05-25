# Screen 16: Proposal Editor

**Route:** `/proposals/[id]`
**Auth required:** Yes
**Reference in app-structure.md:** Section 3.9
**Type:** App (editor screen)

## Purpose

Edit, refine, and send AI-generated proposals. Section-by-section editing with AI assist. Preview and send with e-signature flow.

## Layout

```
┌──────────────────────────────────────────────────────────────────┐
│ TOP TOOLBAR                                                      │
│ [Title] [Customer] [Status] [Preview] [Send]                     │
├────────────┬─────────────────────────────┬────────────────────────┤
│ SECTIONS   │ EDITOR (Center, flexible)   │ AI ASSIST (Right)      │
│ (Left, 200)│                             │ (320px)                │
│            │                             │                        │
│ ● Cover    │ [Selected section content]  │ "Regenerate"           │
│ ● Intro    │                             │ "More formal"          │
│ ● Scope    │ [Edit inline]               │ "Shorter"              │
│ ● Pricing  │                             │ "Add objection..."     │
│ ● Terms    │                             │                        │
│ ● Sign     │                             │ [Custom prompt input]  │
│            │                             │                        │
├────────────┴─────────────────────────────┴────────────────────────┤
│ BOTTOM BAR: Last saved 2m ago • Preview • Send                   │
└──────────────────────────────────────────────────────────────────┘
```

## Sections

### Section 1: Top Toolbar

**Components:**
- **Back link** — returns to /proposals
- **Title** (editable inline, large)
- **Customer name** (clickable → /contacts/[id])
- **Deal link** (if associated, clickable → /deals/[id])
- **Template badge** (Service / Project / Retainer)
- **Status badge** (Draft / Sent / Viewed / Accepted / Rejected)
- **Preview button** — opens preview modal (Section 6)
- **Send button** — primary CTA, opens send modal (Section 7)
- 3-dot menu: Duplicate, Get share link, Archive, Delete

**Behavior:**
- Title edit auto-saves on blur
- Send button disabled if proposal in Sent/Viewed/Accepted/Rejected states (use "Resend" instead)
- Preview opens in modal overlay

### Section 2: Section Navigator (Left, 200px)

**Components:**
- Sticky vertical list of sections
- Each item: section name + completeness indicator (✓ filled / empty / partial)
- Click section → scrolls editor to that section
- Reorder via drag handle (V2)
- "+ Add custom section" button (V2)
- Active section highlighted

**Default sections (vary by template):**

*Service Proposal template:*
1. Cover Page
2. Introduction
3. About Us (workspace info)
4. Scope of Work
5. Deliverables & Timeline
6. Pricing
7. Terms & Conditions
8. Signature

*Project Quote template:*
1. Cover Page
2. Project Overview
3. Approach & Methodology
4. Deliverables
5. Timeline
6. Pricing
7. Terms
8. Signature

*Retainer Agreement template:*
1. Cover Page
2. Engagement Overview
3. Monthly Scope
4. Pricing & Billing Cycle
5. Terms (cancellation, modifications)
6. Signature

**Behavior:**
- Smooth scroll to section on click
- Track scroll position to highlight current section
- Empty sections show subtle warning (incomplete)

### Section 3: Editor (Center, Flexible)

**Purpose:** Edit proposal content section by section.

**Components per section:**
- Section heading (editable inline)
- Content body — textarea (rich text in V2, plain text + markdown in V1)
- AI assist trigger on hover ("✨ Regenerate this section")
- Section-specific UI:

**Cover Page section:**
- Customer name (auto-filled)
- Sender name (your name, editable)
- Date (auto)
- Workspace logo (from settings)
- Optional: cover image upload

**Introduction / Overview / About Us sections:**
- Simple textarea with markdown
- Word count display
- AI assist controls

**Scope / Deliverables sections:**
- Bullet list editor
- Each bullet: editable, deletable, reorderable
- "+ Add item" button

**Pricing section:**
- Editable line items table:
  - Description, Quantity, Unit price, Total (auto-calculated)
  - Drag to reorder rows
  - "+ Add line item" button
  - Subtotal, Tax (optional %), Discount (optional), Final total
- Currency: USD (locked in v1)
- Pricing notes field (free text below table)

**Terms section:**
- Pre-filled with template terms
- Editable rich text
- "Use my saved terms" — pulls from Settings/Workspace
- AI assist: "Make more flexible" / "Stricter"

**Signature section:**
- Auto-filled with:
  - "Signed by [Customer Name]" placeholder (filled when customer signs)
  - "Signed by [Your Name]" (your signature, V2 supports drawn sig from settings)
- Date placeholders
- No editing needed pre-send

**Behavior:**
- Auto-save every 30 seconds (debounced 2s after typing stops)
- Section navigation triggers scroll to that section
- All edits trigger re-save
- Markdown shortcuts: ** for bold, * for italic, - for bullets

**API:**
- `GET /api/proposals/[id]` — full proposal data
- `PATCH /api/proposals/[id]/section/[sectionId]` — update section content
- `POST /api/proposals/[id]/sections` — add custom section (V2)
- `DELETE /api/proposals/[id]/sections/[sectionId]`

### Section 4: AI Assist Panel (Right, 320px)

**Purpose:** Modify selected section content with AI.

**Components:**

*Section-aware controls (change based on selected section):*

For text sections (Intro, Scope, About):
- "✨ Regenerate this section" — re-generates with same context
- Tone shifters:
  - "Make more formal"
  - "Make more casual"
  - "Make more enthusiastic"
- Length shifters:
  - "Make shorter"
  - "Make longer"
  - "Make more concise"
- Content shifters:
  - "Add objection handling for: [input]"
  - "Add a case study reference"
  - "Emphasize ROI/value"

For Pricing section:
- "Suggest pricing structure"
- "Add value justification"
- "Show ROI calculation"

For Terms section:
- "Make terms friendlier"
- "Add cancellation clause"
- "Add late payment clause"

*Custom prompt input:*
- Textarea: "Or tell me what to change..."
- "Apply" button
- Example: "Add a section about our team's experience"

*History:*
- Previous AI generations stored as versions (V2)
- "Undo last AI change" button

**Behavior:**
- Click any AI button → generates new content for selected section
- Show diff preview before applying (V2) or apply directly (V1)
- Generation streams in real-time
- "Apply" / "Discard" buttons appear during preview
- All AI calls use prompt caching for cost efficiency

**API:**
- `POST /api/proposals/[id]/ai-edit` — { sectionId, prompt, mode } → streams new content
- `POST /api/proposals/[id]/section/[sectionId]/revert` — revert to previous version

### Section 5: Bottom Bar

**Components:**
- Last saved timestamp ("Last saved 2 min ago")
- Save status indicator (Saving... / Saved ✓)
- Word count total
- Quick action buttons (right side): Preview, Send

### Section 6: Preview Modal

**Purpose:** Show exactly what the customer will see.

**Components:**
- Full-screen overlay
- Rendered proposal (production HTML/CSS, not editor view)
- Browser-like wrapper for context
- Action buttons at top:
  - "Edit" — closes modal, returns to editor
  - "Get share link" — copies token URL to clipboard
  - "Send Now" — opens send modal
  - "Download PDF" — generates PDF (react-pdf) and downloads

**Behavior:**
- Renders proposal using same component as public viewer (Screen 22)
- Includes all sections in template order
- Pricing table styled professionally
- Signature block shown (unsigned state)

### Section 7: Send Modal

**Purpose:** Final review before sending to customer.

**Components:**
- Recipient input (pre-filled from customer):
  - Email address (editable, validated)
  - Name (auto from contact)
- Personal message textarea (optional):
  - "Hi John, please find the proposal we discussed..."
  - AI suggestion button: "✨ Draft personal message"
- Email subject (auto: "Proposal: [Title]", editable)
- Send options:
  - "Send via my email" (default — uses connected Gmail)
  - "Send via [Product] email" (uses platform email, includes "powered by")
- Tracking toggle: Track views (default on)
- Expiry: "Link expires in [30 days]" (configurable)
- "Send Proposal" primary button
- "Schedule send" (V2)

**Behavior:**
- Validates email
- Submit:
  1. Updates proposal status to Sent
  2. Generates share token + URL
  3. Sends email via user's Gmail (or platform email) with link
  4. Records sent event in activity
  5. Closes modal, redirects to /proposals (list)
- Tracking pixel embedded in email body for open tracking (V1.5)

**API:**
- `POST /api/proposals/[id]/send`
  - Request: `{ recipientEmail, recipientName, personalMessage, subject, sendVia, trackViews, expiryDays }`
  - Response: `{ success, shareUrl, sentAt }`

## Read-only Mode

When proposal status = Sent/Viewed/Accepted/Rejected:

**Behavior:**
- Editor sections become read-only
- "Resend" button replaces "Send"
- "Duplicate to edit" button (creates draft copy)
- Activity panel shown on right: view events, accept/reject events
- For Accepted: show signature info, accepted date, signer details

## Empty / Loading / Error States

- New proposal still generating: show loading with progress
- Generation failed: show error + "Retry generation" button
- Section edit failed: revert + toast
- Send failed: stays in modal with error, allows retry
- Preview generation failed: error message in modal

## API Endpoints Summary

- `GET /api/proposals/[id]`
- `PATCH /api/proposals/[id]` — title, customer, deal link
- `PATCH /api/proposals/[id]/section/[sectionId]` — update section
- `POST /api/proposals/[id]/ai-edit` — AI section edit
- `POST /api/proposals/[id]/send`
- `POST /api/proposals/[id]/resend`
- `POST /api/proposals/[id]/get-link`
- `POST /api/proposals/[id]/preview-pdf` — generate PDF
- `POST /api/proposals/[id]/duplicate`
- `DELETE /api/proposals/[id]`
- `WS /api/ws/proposals/[id]` — real-time view/accept events

## State Management

- Proposal data in client state, synced to server on edits
- Auto-save state machine: idle → typing → debounced save → saved
- AI generation state per section
- Modal states (preview, send)

## Mobile / PWA Adaptations

- Three-column collapses:
  - Sections become collapsible top accordion
  - Editor takes full width
  - AI assist becomes floating button → bottom sheet on tap
- Preview modal full-screen
- Send modal full-screen

## Performance

- Lazy-load sections (only render visible)
- Debounce auto-save to avoid excessive writes
- AI generation: stream tokens for perceived speed
- PDF generation: server-side (react-pdf in Lambda), cache for short period

## Notes

- Proposal versioning (V2): track changes over time, allow comparing versions
- Collaboration (V2): multiple editors with cursor presence
- Comments (V2): inline comments on sections (for internal review pre-send)
- AI quality is critical here — this is the killer feature
- Test prompts extensively before launch
- Watch for AI cost: heavy use of Sonnet 4.5 here — prompt caching essential
- Variable injection (V2): {{customer_name}}, {{date}} placeholders
- Section templates library (V2): reusable section content
