# Feature: Proposal Editor

**Category:** Proposals
**Tier availability:** All tiers (with quota limits)
**Status:** v1
**Build sprint:** Sprint 4
**Related screens:** Screen 16 (Proposal Editor)
**Dependencies:** AI Proposal Generation, Brand Voice, react-pdf

---

## Overview

Section-by-section editor where users review and refine AI-generated proposals before sending. Each section is independently editable with rich text formatting; pricing table has its own structured editor. AI "Refine this section" button per section. Real-time PDF preview. One-click Send (covered in Feature 20).

## Goals

- **Business:** Editor quality = trust in product. Bad editor = users export to Word and abandon.
- **User:** Refine drafts in minutes, not hours. Confident to send.
- **Differentiation:** PandaDoc editor is heavy. Notion-style block editor with AI per-section refine is unique.

## User Stories

- As a user, I want to edit any section of the proposal directly.
- As a user, I want to refine a section with AI ("make this shorter", "more confident").
- As a user, I want to edit the pricing table — add/remove items, change amounts.
- As a user, I want to see a live PDF preview as I edit.
- As a user, I want to save as draft and come back later.

## Detailed Behavior

### Layout (Desktop)

Two-pane split (60/40):
- **Left:** Editor (section list, expandable, edit in place)
- **Right:** Live PDF preview (re-renders on save, debounced 2s)

### Layout (Mobile)

Tabbed:
- Tab 1: Edit
- Tab 2: Preview
- Tab 3: Send

### Section List

Each section card:
- Title (editable inline)
- Content (rich text: bold, italic, lists, links, headings H2/H3)
- "↻ AI refine" button (top right of section)
- Drag handle (reorder sections)
- "..." menu: Duplicate, Delete, Move up/down

### Section Types

- **Text section:** rich text content
- **Pricing table:** structured editor (items, amounts, tax, discount)
- **Image:** upload + optional caption (V1.5)
- **Signature block:** read-only placeholder for e-signature (Feature 20)
- **Terms:** plain text or markdown (workspace default)

### Rich Text Editor

Built on Tiptap or similar (ProseMirror under the hood):
- Bold, italic, underline
- H2, H3 (no H1 in body)
- Bulleted and numbered lists
- Links
- Inline code (V1.5)
- Block quote
- Horizontal rule

Slash command (V1.5): `/heading`, `/list`, `/divider`

### Pricing Table Editor

- Mode toggle: Fixed / Hourly / Itemized
- Itemized: line item rows with description + amount, drag-reorder
- Hourly: rate + estimated hours
- Fixed: single total field
- Tax: optional, percent or absolute
- Discount: optional, percent or absolute
- Auto-compute subtotal, tax, total
- Currency from workspace settings

### AI Refine Section

Each section has a refine button:
1. Click → modal: "How should I refine this?"
2. Options:
   - "Make it shorter"
   - "Make it more confident"
   - "Make it more casual"
   - "Add specifics"
   - "Custom instruction..." (textarea)
3. Submit → Sonnet 4.5 regenerates section
4. Diff view (V1.5) or direct replace (V1)
5. Apply or discard

### Add Section

- "+ Add section" button at end
- Picker: Text / Pricing table / Image / Custom
- New section inserted at end (drag to move)

### Auto-save

- Every change debounced 2s → save to backend
- "Saving..." indicator briefly visible
- Conflict detection if same proposal edited in 2 tabs (last write wins for v1; V2 add collab)

### Preview

- Right pane shows PDF preview
- Renders via react-pdf (or canvas-based renderer for speed)
- Re-renders on save (debounced)
- Pagination shown (e.g., "Page 1 of 3")
- Zoom controls
- Download PDF button (test before send)

### Title Editing

- Title field at top
- AI title suggestion button (uses Sonnet to generate from content)

### Variables (V2)

V1: no variables. All content static.
V2: `{{client_name}}`, `{{client_company}}`, `{{value}}` etc. — replaced on send.

## Acceptance Criteria

### Editor Basics
- [ ] Each section editable inline
- [ ] Rich text formatting works (bold, italic, lists, headings, links)
- [ ] Section title editable
- [ ] Sections reorderable via drag
- [ ] Section duplicate/delete works
- [ ] New section can be added (Text or Pricing)

### Pricing Table
- [ ] Mode toggle (Fixed/Hourly/Itemized) works
- [ ] Itemized: add/remove line items
- [ ] Amounts editable; sum auto-updates
- [ ] Tax and discount calc correctly
- [ ] Currency follows workspace setting

### AI Refine
- [ ] Per-section refine button
- [ ] Modal with preset options + custom instruction
- [ ] Generated refinement in <5s
- [ ] User can apply or discard
- [ ] Quota: counts against monthly proposal limit (1/3 of a proposal) or separate quota (TBD)

### Auto-save
- [ ] Changes saved within 2s of stopping typing
- [ ] "Saving..." indicator visible
- [ ] Offline: queue changes, sync on reconnect (V1.5)
- [ ] Conflict: last write wins, with warning if other tab editing

### Preview
- [ ] Right pane shows PDF preview
- [ ] Updates within 5s of save
- [ ] Page count displayed
- [ ] Zoom 50%-200%
- [ ] Download PDF for testing

### State Management
- [ ] Draft state: editable, not yet sent
- [ ] Sent state: read-only (with "Resend" / "Get link" actions)
- [ ] Viewed state: read-only, with engagement stats visible
- [ ] Accepted/Rejected: read-only, with status

### Performance
- [ ] Editor responsive on 50-section proposal (rare but possible)
- [ ] PDF preview re-render <3s for typical proposal
- [ ] Save latency <500ms

### Mobile
- [ ] Edit, preview, send as tabs
- [ ] Section editing usable on mobile keyboard
- [ ] Pricing table editor works (number inputs, decimal keypad)

## API Contracts

```
GET /api/proposals/[id]
Response: { proposal, lastSavedAt }

PATCH /api/proposals/[id]
Request:  { sections?, pricing?, title?, ...other fields }
Response: { proposal, savedAt }

POST /api/proposals/[id]/refine-section
Request:  { sectionId, instruction }
Response: SSE stream → { content }

POST /api/proposals/[id]/suggest-title
Response: { suggestedTitles: [string] }

GET /api/proposals/[id]/preview
Response: PDF binary stream

POST /api/proposals/[id]/duplicate
Response: { newProposalId }
```

## Data Model

Same as Feature 18 (Proposal entity), plus revision history:

```
ProposalRevision (V1.5: revision history for diff/undo)
PK: PROPOSAL#[proposalId]
SK: REVISION#[timestamp]
Attributes:
  - sectionsSnapshot
  - savedBy
  - savedAt
TTL: 30 days
```

## AI Prompts

See Feature 18 for master generation prompt.

### Section Refine Prompt

```
System: Refine this section of a sales proposal. Apply the user's instruction.
Keep tone and voice consistent with brand voice. Don't invent facts.

Section type: {section_type}
Brand voice: {brand_voice}
Surrounding sections summary: {other_sections}

Current section content:
{content}

User instruction: {instruction}

Output the new section content only (markdown).

Model: claude-sonnet-4.5
Max tokens: 1500
Temperature: 0.5
```

### Title Suggestion Prompt

```
System: Suggest 3 proposal titles based on the content. Each title under 80 chars.

User: Client: {client_name}, Value: {value}, Engagement: {brief_summary_from_executive_section}

Output JSON: { "titles": [str, str, str] }

Model: claude-haiku-4.5
Max tokens: 100
```

## Edge Cases

- **User pastes huge HTML from Word:** Editor strips formatting; preserves text + basic formatting.
- **Network drops while editing:** Queue saves; show "Reconnecting..." banner.
- **User edits in two tabs:** Last save wins; warning on second tab if conflict detected (compare lastSavedAt).
- **Refine fails mid-stream:** Show error, keep original section, retry button.
- **Pricing with 50+ line items:** Editor handles; PDF paginates.
- **Title empty:** Use first 60 chars of executive summary.
- **PDF render fails:** Show error in preview, "Download draft" still works (server-side render).
- **Unsaved changes + browser back:** beforeunload prompt.
- **Section deleted but later wanted:** No undo in V1; V1.5 add revision history.

## Testing Steps

### Test 1: Edit a Section
1. Open generated proposal
2. Click Executive Summary, change text
3. Wait 2s
4. Verify: "Saved" indicator
5. Refresh page
6. Verify: changes persist

### Test 2: AI Refine
1. Section text too generic
2. Click refine → "Make it more confident"
3. Submit
4. Verify: new content appears <5s
5. Verify: tone shift
6. Apply

### Test 3: Add Pricing Item
1. Open pricing table
2. Switch to Itemized mode
3. Add: "Discovery $2K", "Build $5K", "Launch $1K"
4. Verify: subtotal = $8K
5. Add 8% tax
6. Verify: tax = $640, total = $8,640

### Test 4: Reorder Sections
1. Drag "Why Work With Me" above "Investment"
2. Verify: order changes in editor + preview

### Test 5: Live Preview
1. Edit executive summary text
2. Wait 5s
3. Verify: preview updates with new text
4. Verify: pagination intact

### Test 6: Mobile Edit
1. Open editor on phone
2. Tap Edit tab → edit a section
3. Save
4. Tap Preview tab
5. Verify: changes visible

### Test 7: Duplicate Proposal
1. From list, duplicate a proposal
2. Verify: new proposal created with "Copy of [name]"
3. Verify: status = draft (even if original was sent)
4. Edit new copy → changes don't affect original

### Test 8: Auto-save Conflict
1. Open proposal in 2 tabs
2. Edit Section 1 in tab A
3. Edit Section 2 in tab B
4. Save tab B last
5. Verify: tab B's changes win
6. Tab A reload: shows merged content

### Test 9: PDF Render
1. Click "Download PDF preview"
2. Verify: PDF downloads
3. Verify: pricing math correct
4. Verify: brand colors / logo on header

### Test 10: Long Proposal (20+ sections)
1. Add 20 sections
2. Verify: editor still responsive
3. Verify: preview shows all pages

## Performance Targets

- Save latency: <500ms
- Preview render: <3s typical, <5s for long
- AI refine: <5s
- Editor input lag: <16ms (60fps)

## Out of Scope (v2+)

- Real-time collaboration (V2)
- Comments on sections (V2)
- Revision history with diff (V1.5 read-only, V2 with restore)
- Custom blocks / embeds (V2)
- Image upload + insertion (V1.5)
- Custom workspace templates (V2)
- Variable injection `{{...}}` (V2)
- AI translates proposal to client language (V2)
- E-signature within editor preview (V2; v1 happens on public viewer)

## Notes

- **Tiptap is the right base:** lightweight, React-friendly, extensible.
- **PDF render: react-pdf vs Puppeteer:** react-pdf for v1 (simpler, no headless browser). Puppeteer V2 if richer styling needed.
- **Don't auto-save on every keystroke:** debounce 2s; otherwise DB spam + costs.
- **Pricing math:** do all calculations server-side. Client-side just for display.
- **Mobile is genuinely usable:** ~25% of proposal edits happen on mobile (founders refining on go).
- **Reuse from Opsler:** estimate editor patterns if you had them.
- **Watch out for paste-bombing:** users paste 100KB of HTML from Word. Strip aggressively.
