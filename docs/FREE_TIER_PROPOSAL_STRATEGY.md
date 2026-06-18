# Free Tier Manual Proposal Strategy — Best in Market

**Date:** 2026-06-18
**Status:** Strategy document for implementation

---

## The Opportunity

Manually creating a proposal from a template should be a **delightful, < 60-second experience** that produces output rivaling a $49/mo PandaDoc subscription. This is our wedge: make free users wonder why anyone pays PandaDoc $49/mo when Salesler Free does it better.

## Competitive Landscape

| Feature | PandaDoc ($19-49/mo) | BetterProposals ($19-66/mo) | Salesler Free ($0) — Target |
|---------|---------------------|---------------------------|---------------------------|
| Templates | ✅ | ✅ | ✅ (must be pre-seeded + professional) |
| Content library | ✅ | ❌ | ✅ (planned — reusable blocks) |
| E-signature | ✅ | ✅ | ✅ (already built) |
| View tracking | ✅ | ✅ | ✅ (already built — need analytics UI) |
| Brand customization | ✅ | ✅ | ✅ (brand voice, logo, terms) |
| Professional design | ✅ | ✅ | ✅ (rich block model — Phase 2) |
| WYSIWYG editor | ✅ | ✅ | ✅ (proposal editor already built) |
| Bundled CRM | ❌ | ❌ | ✅ (our key differentiator) |
| Multi-channel inbox | ❌ | ❌ | ✅ (unique) |
| AI-generated proposals | Requires higher plan | ❌ | Unlocked at $49/mo |

---

## Strategy: 5 Pillars

### Pillar 1: Pre-Seeded Professional Template Library

**Problem:** New workspaces have zero templates. A free user signing up sees an empty template picker — terrible first impression.

**Solution:** Seed 3 high-quality default templates during workspace bootstrap, one per type. These templates should contain **real, professionally-written content** — not placeholders.

**Template 1: Service Proposal (`service`)**
```
Title: "Professional Services Proposal"
Tone: professional
Sections with pre-written content:
  - Executive Summary: "We are pleased to submit this proposal outlining how [Company Name] will deliver [Service] for [Client Name]. Our approach combines industry expertise with a commitment to measurable results."
  - About You: "[Client Name] is a leader in [Industry]. We understand the unique challenges you face in [Pain Point]..."
  - Understanding: "Based on our initial conversations, we've identified the following key objectives: ..."
  - Scope of Service: "Our engagement will include: ..." (bulleted list placeholder)
  - Deliverables: "We will deliver the following: ..." (bulleted list)
  - Timeline: "Phase 1: Discovery (Weeks 1-2), Phase 2: Implementation (Weeks 3-6)..."
  - Investment: Placeholder for pricing table
  - Why Work With Me: "What sets us apart: ..." (3 bullet points)
  - Next Steps: "1. Review this proposal, 2. Schedule a follow-up call, 3. Sign and return"
  - Terms: Standard default terms from workspace settings
```

**Template 2: Project Quote (`project`)**
Similar structure but focused on project deliverables, timeline phases, team, risks/assumptions, acceptance criteria.

**Template 3: Retainer Agreement (`retainer`)**
Similar structure but focused on monthly services, deliverables, SLA, contract terms.

Each template should use `[placeholder]` syntax for fields the user should customize (clearly flagged in the editor).

### Pillar 2: Smart Pre-Filling

On template creation (before the user touches anything), auto-fill:

| Data Source | Pre-Fills |
|-------------|-----------|
| Workspace profile | `workspaceName`, `logoUrl` (into cover) |
| Workspace default terms | Terms section content |
| Workspace brand voice | Proposal tone default |
| Authenticated user | "Prepared by" name + email |
| Deal (if linked) | Company name, contact name/email, deal name |
| Contact (if selected) | Client name, company, email |

Replace all `[Company Name]` placeholders with the workspace name.
Replace all `[Client Name]` placeholders with contact/deal name.

This means the user's job is to **edit and personalize** — not start from blank.

### Pillar 3: Content Block Library

**Problem:** Competitors (PandaDoc) have reusable content blocks that users can drag into proposals. We don't.

**Solution:** A simple content block library. When editing a proposal section, the user can insert pre-defined blocks:

**Built-in blocks (available to all users):**
- **Guarantee block** — "Our Satisfaction Guarantee: If you're not completely satisfied within the first 30 days, we'll refund your investment in full. No questions asked."
- **ROI Calculator block** — "Based on our analysis, this investment will pay for itself within [X] months through [specific benefit]."
- **Case Study Summary block** — "We recently helped [Company] achieve [Result] in [Timeframe]. Here's how..."
- **FAQ block** — Common client questions with answers
- **Social Proof block** — "Trusted by [X] businesses across [Y] industries"
- **Call to Action block** — Standard next steps with sign button messaging

**User-saved blocks (Solo+):**
Users can save any section or block as reusable content for future proposals.

**How blocks work:** Each block is a `ContentBlock` with pre-written markdown content. Inserting a block adds it to the section's `blocks` array. The rich block renderer handles the display.

### Pillar 4: Guided Creation Experience

A 2-step flow that replaces the 3-step AI wizard for free users:

**Step 1: Choose Template & Context (30 seconds)**
- Template picker showing 3+ templates with visual previews (what each looks like rendered)
- Each template card shows: name, description, section count, preview thumbnail
- Quick context: pick a contact (from contacts list) OR enter name/email manually
- Optionally link to a deal
- "Create Proposal" button

**Step 2: Review & Customize (30 seconds)**
- Not a full editor — a quick review page showing all sections in collapsed view
- Sections already pre-populated from template + smart pre-filling
- Each section shows: title, content preview (first 100 chars), edit button
- "Edit & Send" button → opens full proposal editor

Total time: **under 60 seconds** from clicking "New Proposal" to having an editable, sendable proposal.

### Pillar 5: Professional Output + Analytics

**Output:** The proposal renders using the **same rich block renderer** built in Phase 2. Even though AI didn't generate it, the output looks premium because:
- Cover page with gradient accent, logo, contact info
- Rich typography (display heading, section titles with underlines)
- Professional pricing tables
- Proper PDF generation with watermark + page numbers
- Workspace brand color applied throughout

**Analytics (differentiator):** Free users get basic view tracking:
- "Proposal viewed by [Client] — [Date] at [Time]"
- "Client spent [X] minutes reviewing this proposal"
- "Client scrolled to [section name]"
- Read percentage indicator on proposal card
- Email notification when proposal is viewed (if email integration active)

This is a feature PandaDoc/BetterProposals gate behind paid plans. Giving it free makes Salesler irresistible.

---

## Implementation Plan

### Sprint 1: Foundation
1. **Seed default templates in workspace bootstrap** — create `workspace.bootstrap.ts` template seeding
2. **Smart pre-filling service** — `proposal.service.crud.ts::createFromTemplate` with pre-fill logic
3. **Basic `POST /proposals/create-from-template` endpoint** — as described in FREE_TIER_MANUAL_PROPOSAL_PLAN.md
4. **Frontend: Template picker** — `TemplatePicker.tsx` with template cards and simple create form
5. **Tier-aware routing** — free users see template picker, paid users see AI wizard

### Sprint 2: Enhancement
6. **Content block library** — built-in blocks + insert-from-library flow in editor
7. **Visual template preview** — thumbnail rendering of template sections
8. **Guided 2-step creation flow** — template picker → quick review → editor
9. **Duplicate fix** — remove AI quota check from `duplicateProposal`

### Sprint 3: Analytics
10. **View tracking dashboard for free users** — basic analytics on proposal cards + detail page
11. **Email notification on view** — SES notification when proposal is viewed

---

## Success Metrics

| Metric | Target |
|--------|--------|
| Time to first proposal | Under 60 seconds from signup |
| Free → Solo conversion | 15% within 14-day trial |
| Proposal send rate | Free users send at least 1 proposal |
| NPS on proposal quality | "Professional" or "Excellent" rating |
| Competitive win rate | Users choosing Salesler over PandaDoc for proposals |
