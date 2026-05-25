# Feature: AI Proposal Generation

**Category:** AI / Proposals
**Tier availability:** Free (3/mo, Haiku), Solo (25/mo), Pro (100/mo), Team (unlimited)
**Status:** v1
**Build sprint:** Sprint 4
**Related screens:** Screen 15 (New Proposal), Screen 16 (Proposal Editor)
**Dependencies:** Workspace, Brand Voice Tuning, Sonnet 4.5 / Haiku 4.5, react-pdf

---

## Overview

User describes the engagement in 1-2 sentences ("Build a Shopify integration for Acme, $8K, 4 weeks"). AI generates a full proposal — executive summary, scope, deliverables, timeline, pricing table, terms — using a chosen template (Service / Project / Retainer) and the workspace's brand voice. End-to-end: brief → editable proposal in 90 seconds.

## Goals

- **Business:** Headline killer feature. The 90-second proposal is the demo moment. Drives Pro upgrades.
- **User:** From "I need to write a proposal" to "I have a proposal" before they make coffee.
- **Differentiation:** PandaDoc has templates; Better Proposals has design. Neither generates content. We do both.

## User Stories

- As a user, I want to type a brief and get a full proposal draft.
- As a user, I want the proposal to use my brand voice and default terms.
- As a user, I want to pre-fill from a deal (uses deal context).
- As a user, I want to edit any section before sending.
- As a user, I want to track my monthly AI proposal usage.

## Detailed Behavior

### Entry Points

1. From Pipeline / Deal: "New Proposal" button → pre-fills client + deal context
2. From Proposals list: "+ New Proposal" → blank brief form
3. From AI brief / suggestion: "Draft proposal for Acme" → one-click

### Brief Form

- Client (autocomplete from contacts)
- Engagement type (Service / Project / Retainer) → picks template
- Quick brief (textarea): "What are you proposing? 1-2 sentences."
- Value: optional ($X)
- Timeline: optional (X weeks)
- "Generate" button

### Generation Flow

1. Click Generate → loading screen with progress milestones ("Drafting executive summary...", "Building scope...", "Setting pricing table...")
2. Backend calls Sonnet 4.5 (or Haiku for Free) with structured prompt
3. Response is a JSON object of sections (see prompt below)
4. Stream sections to UI as they generate (best UX)
5. After ~30-60s, full proposal renders in editor (Feature 19)
6. Quota decremented (visible in usage indicator)

### Template Coverage

Three templates — each is a section ORDER, not content:

**Service Template:**
1. Executive Summary
2. About You (workspace boilerplate)
3. Understanding (problem statement)
4. Scope of Service
5. Deliverables
6. Timeline / Milestones
7. Investment (pricing)
8. Why Work With Me
9. Next Steps
10. Terms

**Project Template:**
1. Executive Summary
2. Project Overview
3. Approach
4. Deliverables
5. Timeline & Phases
6. Investment
7. Team
8. Risks & Assumptions
9. Acceptance Criteria
10. Terms

**Retainer Template:**
1. Executive Summary
2. Service Description
3. Monthly Deliverables
4. SLA / Response Times
5. Pricing (monthly)
6. Contract Terms (duration, renewal)
7. Out-of-Scope Items
8. Next Steps
9. Terms

### Pricing Table Generation

AI infers pricing structure from brief:
- Fixed price → one line item with total
- Hourly → estimated hours × rate
- Itemized → breaks down (e.g., "Discovery: $2K, Build: $5K, Launch: $1K")

User-configured defaults inform: currency, tax rate, payment terms.

### Brand Voice & Defaults

Pulled from workspace settings:
- Brand voice description (passed in prompt)
- Default terms (appended as-is, not regenerated)
- Default closing / next steps text
- Company name, founder name, logo

### Free Tier Differences

- Uses Haiku 4.5 (lower quality, faster, cheaper)
- 3 proposals/month limit
- One template only (Service)
- Watermarked "Generated with [Product]" at bottom (V1.5 enforcement)

### Quota Display

- Always visible in proposal editor: "12 of 25 proposals this month"
- Click to see usage breakdown + upgrade CTA

## Acceptance Criteria

### Generation
- [ ] User can submit brief and get full proposal in <90s (P95)
- [ ] All 10 sections generated for chosen template
- [ ] Pricing table created based on brief
- [ ] Brand voice applied (matches workspace style)
- [ ] Default terms included verbatim
- [ ] Streamed sections appear as ready (perceived speed)

### Tier Gating
- [ ] Free: max 3 proposals/month, Haiku model, Service template only
- [ ] Solo: 25/month, Sonnet 4.5, all templates
- [ ] Pro: 100/month, Sonnet 4.5, all templates
- [ ] Team: unlimited, Sonnet 4.5, all templates
- [ ] Quota indicator visible in editor
- [ ] At limit → block + upgrade modal

### Content Quality
- [ ] No "Lorem ipsum" or placeholder text in output
- [ ] Numbers in pricing table sum correctly
- [ ] No mentions of competitors or pricing not in brief
- [ ] No hallucinated client details (e.g., wrong industry)
- [ ] Tone matches brand voice within 80% accuracy (manual eval)

### Pre-fill
- [ ] From deal: client name, value, deal context auto-populated
- [ ] From contact: client name, email pre-set
- [ ] From AI suggestion: brief pre-filled

### Performance & Cost
- [ ] P50 latency: 30s
- [ ] P95 latency: 90s
- [ ] Cost per Sonnet proposal: ~$0.30
- [ ] Cost per Haiku proposal: ~$0.05
- [ ] Prompt caching: system + brand voice (1h TTL)

### Edge Cases
- [ ] Brief too short ("a website") → AI asks clarifying question or generates with assumptions noted
- [ ] Brief too long (>2000 chars) → truncates with notice
- [ ] Generation failure mid-stream → resume or retry
- [ ] User navigates away during gen → continues in background; result waits in editor

### UX
- [ ] Progress milestones during generation (psychological speed)
- [ ] Cancel button available
- [ ] Error states with retry
- [ ] Quota nearing limit (90%): warning banner

## API Contracts

```
POST /api/proposals/generate
Request:  {
  template: 'service' | 'project' | 'retainer',
  brief: string,
  client: { name, email, company? },
  dealId?: string,
  estimatedValue?: number,
  timeline?: string,
  customInstructions?: string  // V1.5
}
Response: Server-Sent Events stream:
  - { type: 'section_start', section: 'executive_summary' }
  - { type: 'section_content', section, content }
  - { type: 'section_complete', section }
  - { type: 'pricing_generated', table }
  - { type: 'complete', proposalId }

POST /api/proposals/[id]/regenerate-section
Request:  { sectionId, instructions? }
Response: SSE stream with new section content

GET /api/usage/proposals
Response: { used: N, limit: N, resetAt: ISO, model: 'haiku'|'sonnet' }
```

## Data Model

```
Proposal
PK: WORKSPACE#[wsId]
SK: PROPOSAL#[proposalId]
Attributes:
  - title
  - template
  - clientName, clientEmail
  - dealId (nullable)
  - sections: [{ id, type, title, content, order }]
  - pricing: { mode: 'fixed'|'hourly'|'itemized', currency, items: [...], subtotal, tax, total }
  - status: 'draft'|'sent'|'viewed'|'accepted'|'rejected'|'expired'
  - createdAt
  - createdBy
  - generationMeta: {
      model, tokenInput, tokenOutput, cost, durationMs, regenCount
    }
GSI1: by status + recentlyCreated
GSI2: by dealId (proposals per deal)

ProposalUsage (monthly billing)
PK: WORKSPACE#[wsId]
SK: PROPOSAL_USAGE#[YYYY-MM]
Attributes:
  - count
  - resetAt
```

## AI Prompts

### Master Generation Prompt

```
System (cached): You generate sales proposals for indie founders and small
teams. Output is a JSON object with named sections. Each section has a clear
purpose. Write in the user's brand voice. Be specific, not generic. Don't use
buzzwords. Don't invent client details not in the brief.

Output schema:
{
  "title": string,
  "sections": [
    { "id": string, "title": string, "type": string, "content": string (markdown) }
  ],
  "pricing": {
    "mode": "fixed" | "hourly" | "itemized",
    "items": [{ "description": string, "amount": number }],
    "currency": string,
    "tax": number,
    "total": number,
    "paymentTerms": string
  }
}

User:
Template: {template}
Brand voice: {brand_voice}
Default terms: {default_terms}
Workspace name: {workspace_name}
Founder name: {user_name}

Brief:
{brief}

Client: {client_name} ({client_email})
Estimated value: {value}
Timeline: {timeline}

Generate the full proposal JSON. No preamble. No markdown fences.

Model: claude-sonnet-4.5 (or claude-haiku-4.5 for Free)
Max tokens: 4000
Temperature: 0.5
Prompt caching: system prompt + brand voice
Streaming: yes (server-sent events to client)
Cost: ~$0.30 (Sonnet) / ~$0.05 (Haiku) per generation
```

### Section Regeneration Prompt

```
System: Rewrite this section of a proposal. Keep tone and brand voice consistent
with the rest of the proposal. Apply the user's instructions if any.

Section type: {section_type}
Current content:
{current_content}

User instructions: {user_instructions or "make better"}

Surrounding proposal context (other sections):
{summary_of_other_sections}

Output the new section content only (markdown, no fences).

Model: claude-sonnet-4.5
Max tokens: 1000
Temperature: 0.6
```

## Edge Cases

- **Brief is just "build a website":** AI generates with assumed scope, marks assumptions in scope section.
- **Brief contradicts itself:** AI flags ambiguity in a note section.
- **Client name has special chars (e.g., "Müller GmbH"):** Preserve unicode throughout.
- **Currency != USD:** Workspace default; pricing in correct currency.
- **Generation timeout (>120s):** Show retry; partial sections preserved.
- **User refreshes mid-stream:** Resume from where it stopped (sections saved as they complete).
- **Brand voice not set:** Use sensible default (professional, conversational, direct).
- **Default terms include legal boilerplate (5+ pages):** Render as-is; don't AI-generate.

## Testing Steps

### Test 1: First-Time Generation
1. New user, no brand voice set
2. New proposal: brief "Design landing page for fintech, $3K, 2 weeks"
3. Submit
4. Verify: full proposal generated in <90s
5. Verify: all sections present (10 for Service template)
6. Verify: pricing table = $3K
7. Verify: client name appears in 3+ places

### Test 2: With Brand Voice
1. Brand voice: "Casual, lots of dashes, no jargon"
2. Generate proposal
3. Verify: tone matches (no "synergies", "deliverables-driven")
4. Verify: dashes used naturally

### Test 3: Quota Enforcement
1. Solo user generates 25 proposals this month
2. Attempt 26th
3. Verify: blocked with upgrade modal
4. Verify: quota indicator shows 25/25

### Test 4: Free Tier
1. Free user generates with Haiku
2. Verify: output reasonable quality but more generic
3. Verify: Service template only available
4. Verify: quota 3/mo enforced

### Test 5: Streaming
1. Open browser dev tools, generate proposal
2. Verify: SSE messages stream in
3. Verify: UI updates progressively (Executive summary first, etc.)

### Test 6: From Deal Pre-fill
1. Deal "Acme, $8K, in Proposal stage"
2. Click "New Proposal" from deal
3. Verify: client = Acme, value pre-filled, deal context in brief

### Test 7: Section Regeneration
1. Generated proposal, executive summary too generic
2. Click "↻ Regenerate this section"
3. Verify: new summary, varies from original
4. Verify: pricing untouched

### Test 8: Cost Tracking
1. Generate 5 Sonnet proposals
2. Check internal cost log
3. Verify: total ~$1.50 (with caching)
4. Verify: workspace cost tracker updated

### Test 9: Cancel Mid-Generation
1. Start generation, click Cancel after 5s
2. Verify: stream aborted
3. Verify: partial sections discarded (no half-baked proposal saved)

### Test 10: Resume After Refresh
1. Generation in progress, refresh page
2. Verify: backend continues, completes
3. Return to proposals list
4. Verify: proposal there, complete

## Performance Targets

- P50 generation time: 30s
- P95: 90s
- Cost Sonnet: ~$0.30/proposal (with cache)
- Cost Haiku: ~$0.05/proposal
- Streaming first-byte: <3s

## Out of Scope (v2+)

- AI proposal from voice memo (V1.5)
- AI proposal from email thread context only (V1.5)
- Multi-language proposals (V2)
- Custom templates per workspace (V2)
- Variable injection `{{customer_name}}` patterns (V2)
- Proposal versioning with diff (V2)
- AI legal review of terms (V3+)
- Image generation for proposals (V2)
- Custom workspace template builder (V2)
- AI translates proposal to client's language (V2)

## Notes

- **Cost watch:** Sonnet 4.5 at $3/M input + $15/M output. Typical proposal: ~3K input + 2K output ≈ $0.30. Caching cuts input cost by 90%.
- **Streaming UX matters:** even if total time is 60s, streaming makes it feel instant.
- **Default terms:** never AI-generate. Workspace owner sets verbatim text. Legal risk if AI invents terms.
- **Reuse from Opsler:** any react-pdf templates as starting point. Anthropic streaming wrapper.
- **Brief quality = output quality:** if brief is "build thing for client" output will be generic. UX should nudge for more detail.
- **Watermark Free tier:** "Generated with [Product]" footer creates viral growth.
- **Track which sections users regenerate:** that's your prompt-quality signal.
