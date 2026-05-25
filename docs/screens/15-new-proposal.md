# Screen 15: New Proposal Flow

**Route:** `/proposals/new` (with optional `?dealId=[id]` or `?contactId=[id]` query params)
**Auth required:** Yes
**Reference in app-structure.md:** Section 3.8
**Type:** App (creation flow)

## Purpose

Generate a complete proposal in under 90 seconds via AI. Multi-step wizard: context → brief → AI generation → editor (Screen 16).

## Layout

Multi-step wizard, single column, large card on neutral background.

```
┌──────────────────────────────────────────────┐
│  New Proposal               Step 2 of 3      │
│  ───●●○───                                   │
├──────────────────────────────────────────────┤
│                                              │
│         [STEP CONTENT]                       │
│                                              │
│         [Back]  [Continue]                   │
│                                              │
└──────────────────────────────────────────────┘
```

## Steps

### Step 1: Context

**Purpose:** Establish who and what this proposal is for.

**Components:**
- H1: "Who's this proposal for?"

*Customer selection:*
- Searchable autocomplete: existing contacts or "+ Create new contact"
- Selected: shows contact card (name, email, company)

*Deal link:*
- Autocomplete: existing deals OR "+ Create new deal"
- Pre-filled if `?dealId=[id]` provided
- Optional: can skip if proposal isn't tied to a deal

*Proposal title:*
- Text input
- AI suggestion based on deal context (button: "✨ Suggest title")
- Examples below input: "Q3 Marketing Services for Acme Corp", "Website Redesign Proposal"

*Template selection:*
- 3 cards horizontally:
  - **Service Proposal** — for ongoing services, retainers, scope of work
  - **Project Quote** — for one-time projects with deliverables
  - **Retainer Agreement** — for monthly retainers with terms
- Each shows preview of structure
- Click to select (highlight border)

**Primary CTA:** "Continue" (disabled until customer + title + template selected)

**API:**
- `GET /api/contacts/search?q=` — for contact autocomplete
- `GET /api/deals/search?q=` — for deal autocomplete
- `POST /api/proposals/suggest-title` — { dealId } → AI-generated title

### Step 2: Brief

**Purpose:** Tell AI what to write about.

**Components:**

*Free-form brief textarea:*
- H1: "What are you proposing?"
- Sub: "Paste a job description, call notes, or describe in your own words. The more context, the better the proposal."
- Large textarea (~10 rows visible)
- Character count + recommended length hint ("Aim for 100-500 words")
- Placeholder example text

*Pricing section:*
- H2: "Pricing"
- Mode toggle: Itemized | Fixed Price | Hourly
- **Itemized mode**: dynamic table with rows
  - Each row: Item name, Quantity, Unit price, Total (calculated)
  - "+ Add line item" button
  - Subtotal at bottom, with optional tax % field
- **Fixed price mode**: single price input + brief description
- **Hourly mode**: hourly rate + estimated hours = total

*Optional fields:*
- Deadlines / Timeline (text)
- Special terms (text)
- Tone selector: Professional (default) | Friendly | Direct | Detailed

**Primary CTA:** "Generate Proposal ✨" (with AI sparkle icon)

**API:**
- Validates brief length, pricing structure on continue

### Step 3: AI Generation (Loading)

**Purpose:** Generate content while user waits.

**Components:**
- Loading visual (animation: sparkle, pulse, or progress)
- Status text updates:
  - "Drafting introduction..."
  - "Creating scope of work..."
  - "Generating pricing breakdown..."
  - "Polishing language..."
- Estimated time: "~30 seconds"
- Cancel button (returns to brief)

**Behavior:**
- POST /api/proposals/generate with context + brief + pricing
- Server streams AI response (Sonnet 4.5)
- Progress events sent via WebSocket
- On completion: redirect to /proposals/[id] (Screen 16 - editor)
- On error: return to brief with error message

**API:**
- `POST /api/proposals/generate` — initiates generation, returns proposalId
- `WS /api/ws/proposals/[id]/generation` — progress updates

**Generation logic:**
- Prompt template per selected template type (Service / Project / Retainer)
- Includes user's workspace context (brand voice if set, past proposal patterns)
- Cached prompt prefix (Anthropic prompt caching)
- Generated content stored in DynamoDB, ready for editor

## Step Indicators

**Components:**
- Progress dots at top of card: ● ● ○
- Step labels: "Context > Brief > Generate"
- Clickable to go back to previous steps (forward locked until current step valid)

## Validation

**Step 1:**
- Customer required
- Title required (1-100 chars)
- Template required

**Step 2:**
- Brief: 20-2000 chars
- Pricing: at least one valid line item OR fixed price > 0 OR hourly with both fields
- Tone selected (default: Professional)

## Empty / Pre-filled States

- Coming from a deal: customer + deal pre-filled, brief field shows "Pulling context from recent emails... (skip to write your own)"
- Coming from a contact: customer pre-filled
- Coming from a conversation: brief auto-populated with AI summary of the conversation

## Loading / Error States

- Step transitions: smooth slide animation
- Title suggestion: button shows spinner
- Generation: streaming progress text
- Generation failure: clear error + "Try again" button (preserves brief)

## API Endpoints Summary

- `GET /api/contacts/search?q=`
- `GET /api/deals/search?q=`
- `POST /api/proposals/suggest-title`
- `POST /api/proposals/generate` — main generation endpoint
- `WS /api/ws/proposals/[id]/generation`

## State Management

- Wizard state in React state (or URL hash: #step2)
- Form state per step
- Generated content streamed in
- Cancel returns to previous step with state preserved

## Mobile / PWA Adaptations

- Single-column always (already mobile-friendly)
- Larger inputs
- Pricing table: switch to stacked rows on narrow screens
- Generation step full-screen with prominent visual

## Tier Gating

- Free tier: Limited to 3 proposals/month, basic AI (Haiku), 1 template
- Solo+: All templates, Sonnet 4.5
- When at limit: blocks creation with upgrade prompt

## Notes

- Pre-fill brief from deal activity: AI summarizes recent emails into a starting brief
- "Use previous proposal" option (V2): select past accepted proposal as template
- Save draft mid-flow: auto-save after Step 1 even if not generated
- Custom templates per workspace (V2)
- "Voice memo to proposal": record a brief verbally, AI transcribes + generates (V1.5)
- Track conversion: how many users reach Step 3 / how many complete generation
- Target: 80% complete the flow once started
