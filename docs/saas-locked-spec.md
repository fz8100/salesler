# Founder-Led Sales OS — Locked Specification

**Status:** Locked. No additions to v1 from here. Anything new goes to V2 backlog.
**Last updated:** May 24, 2026 (revision 2 — auth, PDF, and payments decisions resolved)
**Product name:** TBD (researching — direction: include "sales" or founder-related identifier)

---

## 1. Product Overview

### Vision

An AI-native sales operating system built specifically for founder-led sellers — solo founders, indie SaaS owners, freelancers, and 1–5 person teams doing their own B2B sales. Replaces the patchwork of Notion + ChatGPT + Apollo + PandaDoc + spreadsheets that founders currently use.

### Core Positioning

**Tagline direction:** *"CRM is for sales teams. You're not a sales team."*

**One-line pitch:** *"Your founder sales OS. Auto-built pipeline from every channel you sell on. AI drafts follow-ups, generates winning proposals, and tells you what's slipping. Built for founders, not sales teams."*

### Primary ICP

- Solo founders doing founder-led B2B sales
- Indie SaaS owners (1–3 person teams)
- Freelancers selling B2B services
- Small agencies (under 10 people)

### Secondary ICP

- Founder + 2–4 SDRs in early-stage startups
- 2–3 cofounder teams sharing sales workload

### Revenue Target

- **$10,000 MRR** within 12–18 months
- ~145 paying customers at blended ARPU ~$69
- Sustainable indie SaaS business; not chasing VC scale

---

## 2. Pricing Structure (LOCKED — Option A)

Will revisit after first 50 paying customers based on real behavior.

| Tier | Price | Users | Proposals/mo | Notes |
|---|---|---|---|---|
| **Free** | $0 | 1 | 3 | Basic pipeline, no AI drafting. Acquisition channel. |
| **Solo** | $49/mo | 1 | 25 | Full integrations, AI follow-ups, email support |
| **Pro** | $99/mo | 2 | 100 | Voice memos, daily brief, premium AI, priority support |
| **Team** | $199/mo | 5 | Unlimited | All features, shared workspace, team analytics |

**Notes:**
- All AI usage capped per workspace (not per user) to protect margins
- No e-signature on Free tier (Solo and above)
- BYOK for Opus 4.7 = V2 feature (deferred)
- Pricing locked but will be revisited based on usage data at ~50 customers

---

## 3. v1 Feature Set (LOCKED)

### Pipeline & Deal Management

- Email + password authentication (via Clerk)
- Workspace concept (multi-tenant, supports Team tier)
- Auto-built pipeline from connected email + calendar
- Kanban-style pipeline view (deal value, close date, stage)
- Per-deal activity timeline aggregating all channels
- Notes per deal (free-form, manual)
- Won/lost tracking with reasons
- Contact + company unified view
- Simple stage management (configurable per workspace)

### Integrations

- **Google Calendar OAuth** (standard verification — no CASA needed)
- **Gmail integration via IMAP + app password** (primary path, no OAuth verification ceiling)
- **OAuth Gmail option** with warning + 100 user test cap (available but secondary)
- **Slack OAuth** (DMs + channels for sales conversation tracking)
- **Chrome browser extension** — capture X (Twitter) DMs + LinkedIn messages to deals with one click
- **Dodo Payments** (subscription billing, seat management)

### AI Features

- AI auto-detection of sales conversations from inbox (Haiku 4.5)
- AI-drafted follow-ups using full thread context (Sonnet 4.5)
- Smart follow-up reminders (deals dormant >N days)
- Daily morning brief — AI summary of what needs attention (delivered via in-app + email)
- Voice memo → deal note (Deepgram transcription + Haiku for extraction)
- AI-generated next actions after meetings
- Tone matching for AI drafts (few-shot from user's past emails)

### Proposal Generation

- AI proposal generation from deal context + user brief (Sonnet 4.5)
- 2–3 hardcoded professional templates: Service Proposal, Project Quote, Retainer Agreement
- Pricing tables with line items (name, qty, price, total) — USD only in v1
- PDF export
- Shareable proposal links (token-authenticated) with view tracking (opened, time spent, pages scrolled)
- E-signature via HTML5 canvas
  - Capture signature as PNG
  - Store timestamp + IP + signer email for audit trail
  - "I agree this is my legal signature" checkbox above canvas
  - Qualifies under E-SIGN Act and eIDAS for non-regulated B2B contracts
- Manual proposal status flow: Draft → Sent → Viewed → Accepted/Rejected
- Auto-update deal stage when proposal status changes

### Team Features (Minimal Multi-User)

- Workspace concept with shared pipeline
- Invite team member via email (Clerk-handled invite flow)
- Each user connects their own Gmail/Calendar/Slack
- Activity timeline shows `created_by` / `assigned_to`
- Two roles only: **Owner** (billing + member management) and **Member** (full product access)
- Seat-based billing via Dodo Payments
- Per-workspace AI usage caps

### Notifications

- WebSocket-based real-time updates (no polling)
- In-app notification center
- Email notifications for daily brief + critical events (deal slipping, proposal viewed, signed)
- Transactional email via AWS SES

### User-Facing Polish

- Onboarding designed for sub-60-second time to value
- Clean Linear/Notion-grade UX (not Salesforce/Pipedrive)
- PWA support (no native mobile app in v1)

---

## 4. v2+ Features (Explicitly Deferred)

These will NOT be built in v1 regardless of customer requests. Anything outside this list goes to a V2 backlog file.

- BYOK for Opus 4.7 (and any other LLM provider) — V2
- Native call recording / transcription (beyond voice memos) — V2
- Custom branding (logo upload, color schemes) — V2
- Documenso / DocuSign integration for regulated e-sign — V2
- Multi-currency, tax calculation, discount codes — V2
- Template customization / WYSIWYG proposal editor — V2
- Native mobile apps (PWA only in v1) — V2
- X API direct integration ($200+/mo cost; browser extension covers it) — V2/V3
- LinkedIn API integration (no legitimate option exists, never)
- Custom fields on deals/contacts — V2
- Automated cold email sequences — intentionally not building
- Multi-LLM provider support beyond Anthropic — V2
- Granular role-based permissions beyond Owner/Member — V2
- Per-user analytics dashboards / leaderboards — V2
- Deal assignment workflows / round-robin — V2
- @mentions, comments, threaded discussions on deals — V2
- Notification preferences per user — V2
- Private vs shared notes distinction — V2

---

## 5. Tech Stack (LOCKED)

### Frontend

- **Next.js** (React) on **Vercel** or AWS Amplify
- Tailwind CSS (utility-first, no custom design system in v1)
- TypeScript

### Backend

- **AWS Lambda** + **API Gateway** (Node.js runtime)
- **API Gateway WebSocket APIs** for real-time updates
- **EventBridge** for scheduled jobs + async workflows

### Database

- **DynamoDB** with single-table design
- All records keyed by `workspace_id` for multi-tenant isolation
- Connection table for WebSocket session tracking

### Authentication

- **Custom JWT-based authentication** (rolling our own — proven path from Opsler)
- Library: `jsonwebtoken` or `jose` for JWT operations
- Password hashing: **argon2id** (bcrypt 12+ rounds as fallback)
- Access tokens: 15-minute expiry, in-memory client storage only
- Refresh tokens: 30-day expiry, rotated on use, stored hashed in DynamoDB, httpOnly cookies
- Custom UI components built with Tailwind (sign-in, sign-up, password reset, email verification, accept invite)
- Rate limiting on login attempts (5 attempts / 15 min per IP + per email)
- Token revocation list in DynamoDB for logout/security events
- Audit log table for security events (login, password change, role change, invite accepted)

### Security Checklist for JWT Implementation

- argon2id password hashing
- Short-lived access tokens + rotated refresh tokens
- Refresh tokens stored hashed, never raw, invalidated on rotation
- HTTPS-only, httpOnly cookies for refresh tokens (CSRF protection via SameSite=Strict)
- Access tokens in memory only on client (never localStorage)
- Rate limit login + signup endpoints
- Email verification required before workspace creation
- Token revocation enforced on logout / password change / security events
- Password requirements: 8+ chars minimum, validated against common-password list
- Sign-out invalidates server-side refresh token
- Audit log for all auth-sensitive actions
- Workspace invite tokens: single-use, 7-day expiry, crypto.randomBytes generated

### AI / LLM

- **Anthropic API direct** (no middleware)
- **Haiku 4.5** for: email classification, light extraction, routing tasks
- **Sonnet 4.5** for: follow-up drafting, proposal generation, high-quality outputs
- **Prompt caching** for templated workflows (proposals, follow-up patterns)
- **Model routing internal** — users don't pick models, system routes by task

### Voice Transcription

- **Deepgram** for voice memo transcription (cheaper than Whisper API)

### Payments

- **Dodo Payments** (LOCKED — already approved, MoR handling for tax/compliance, India-friendly)
- **Seat-based billing**: confirmed supported via Dodo's add-on mechanism (one base subscription + add-on per additional seat)
- **Lifetime deals**: confirmed supported (one-time payments alongside subscriptions on the same customer)
- **Implementation pattern**: same approach used in Opsler — seat-based proration and LTD flows already proven

### Email

- **AWS SES** for transactional emails from the platform (welcome, password reset, daily brief, notifications, billing)
- **nodemailer + user's SMTP** for sending emails on behalf of users (IMAP users)
- **Gmail API `gmail.send` scope** for OAuth-connected users

### IMAP

- **imapflow** Node.js library (modern async/await, well-maintained)
- **mailparser** for parsing message bodies/headers/attachments
- Polling pattern via EventBridge (1–2 minute intervals; fits Lambda)
- Per-account encryption of app passwords via AWS KMS

### Storage

- **AWS S3** for:
  - E-signature PNG storage
  - Voice memo audio (transient, can delete after transcription)
  - Generated PDFs (cache only; regenerate on demand)

### PDF Generation

- **@react-pdf/renderer** (LOCKED — JSX components, no Chromium dependency, fast Lambda cold starts, reusable React component templates)

### Browser Extension

- Chrome Manifest V3
- Supports LinkedIn DM capture + X (Twitter) DM capture
- Auth bridge to main app
- DOM parsing with regular maintenance expected (LinkedIn actively fights this)
- Firefox/Edge in V1.5

---

## 6. Architecture Principles (Locked)

1. **AWS serverless from day one** — Lambda + DynamoDB + API Gateway. No EC2/ECS in v1.
2. **WebSockets from day one** — lesson from Opsler. API Gateway WebSocket APIs with connection table in DynamoDB. No retrofitting later.
3. **Single-table DynamoDB design** — workspace_id as partition key foundation.
4. **AI cost discipline** — hard usage caps per workspace, aggressive model routing (Haiku default, Sonnet only when needed), prompt caching for templates.
5. **Multi-tenant from day one** — every record gets workspace_id even if multi-user not yet exposed in UI.
6. **No premature optimization** — ship fast, fix performance only when measurable bottlenecks appear.

---

## 7. Email Strategy Summary

| Use Case | Service | Auth | From Address |
|---|---|---|---|
| User reply to customer (IMAP user) | SMTP via nodemailer | User's app password | User's Gmail address |
| User reply to customer (OAuth user) | Gmail API `gmail.send` | User's OAuth token | User's Gmail address |
| Welcome / onboarding | AWS SES | Platform IAM | hello@yourapp.com |
| Password reset | AWS SES | Platform IAM | noreply@yourapp.com |
| Daily morning brief | AWS SES | Platform IAM | brief@yourapp.com |
| Billing notifications | AWS SES (or Dodo) | Platform/Dodo | billing@yourapp.com |
| Proposal view notifications | AWS SES | Platform IAM | notifications@yourapp.com |

---

## 8. Google OAuth Path

### Calendar
- Standard verification only (sensitive but NOT restricted scope)
- 4–6 week Google review process
- **File application Week 1**

### Gmail
- **Primary path: IMAP + app password** (no Google verification ceiling, unlimited scale)
- **Secondary path: OAuth with unverified warning** (capped at 100 test users; cleaner UX for those who accept warning)
- **Future path: CASA security audit + OAuth restricted scope verification** ($10K–$75K cost; only when revenue justifies — likely V3+)

### Why IMAP is the primary

- Zero verification bureaucracy
- Unlimited scale from day one
- Works across multiple email providers (Gmail, Outlook, iCloud, Fastmail, custom domains)
- App password UX acceptable for technical-adjacent founder ICP
- 3-step onboarding: enable 2FA → generate app password → paste

---

## 9. Competitive Landscape

### Direct Competitors

| Tool | Positioning | Pricing | Threat Level |
|---|---|---|---|
| **Folk** | Relationship-driven CRM | $24–80/user/mo | **High** — closest positioning, LinkedIn ext, AI features |
| **Attio** | AI-native CRM for fast-scaling teams | $0 / $29 / $69 / Custom | **High long-term** — funded, fast iteration |
| **Salesflare** | CRM for small teams | $29–99/user/mo | Medium |
| **Streak** | CRM inside Gmail | $19–129/mo | Medium (legacy UX) |
| **HubSpot Free** | Everything for everyone | $0 + paid tiers | Gravity well at bottom |
| **Bonsai** | All-in-one for freelancers | $21–52/mo (annual) | **Medium adjacent** — similar breadth, freelancer-positioned |

### Adjacent Proposal Tools (We Partially Replace)

| Tool | Positioning | Pricing |
|---|---|---|
| **PandaDoc** | Document workflow | $19–49/user/mo |
| **Better Proposals** | Modern proposals | $19–66/mo |
| **Qwilr** | Interactive proposals | $35–89/mo |

### Where We Win

1. **Bundled scope no one else has** — CRM + AI proposals + e-sign + multi-channel capture in one product
2. **Multi-channel pipeline including X DMs** — founders sell on X; nobody captures this
3. **Voice memo → notes** — genuinely unique feature
4. **Daily morning brief** — habit-forming, no competitor has it
5. **Founder-specific positioning** — emotional clarity Folk/Attio can't match
6. **AI-native from day one** — not retrofitted

### Where We Lose

1. **Higher entry price** ($49 vs Folk's $24)
2. **Zero track record** — no reviews, no testimonials, no brand
3. **No native mobile app** (PWA only)
4. **No email sequences for cold outreach** (intentionally cut)
5. **Smaller integration surface** (Gmail/Calendar/Slack only in v1)
6. **Solo dev velocity** vs funded teams
7. **OAuth verification ceiling** (mitigated via IMAP path)

### Strategic Positioning Bets

- **Win on founder identity, not features.** Folk and Attio can copy features in 6 months; they can't claim founder-led positioning without abandoning their team-focused ICP.
- **Make AI feel native, not bolted on.** Conversation-first UI where AI is the primary interaction, not a sidebar.
- **Ship multi-channel capture (X DMs especially) before Folk does.**
- **Develop one signature feature** — the daily morning brief as habit-forming ritual.

---

## 10. Distribution Strategy

### Channel Tiers (Lead Hard, Skip the Rest)

**Tier 1 — Lead channels (must execute):**
1. **X (Twitter) build-in-public** — daily progress, lessons, behind-the-scenes; 1–2 posts/day; ~1 hour/day
2. **SEO + pSEO** — comparison pages (15–20), free tools (3–5), programmatic templates (100–300)

**Tier 2 — Supporting channels:**
3. Product Hunt launch (one-shot — make it count)
4. IndieHackers community presence + product directory
5. Reddit (helpful + occasional story posts in r/SaaS, r/Entrepreneur, r/indiehackers, r/SaaSSales, r/freelance, r/agency)

**Tier 3 — Selective tactics:**
6. YouTube tutorials (1–2/week — slow compound)
7. Newsletter sponsorships (after organic validation)
8. Affiliate / referral program (30% recurring)
9. Niche directory submissions (10 that matter, not 100)

**Tier 4 — Skip:**
- Cold email (proven slow for greenfield products)
- LinkedIn organic
- Paid Google/Meta/TikTok ads
- Generic press / PR

### Phased Plan

**Phase 1 — Pre-launch (months 0–3)**
- File OAuth verification Week 1
- Marketing site live by Week 2
- Start X build-in-public Week 2, never stop
- Comparison pages: 1/week starting Week 4
- Build free tools in parallel during product dev
- Waitlist signup live
- **Goal:** 500–1500 X followers, 200–800 waitlist signups

**Phase 2 — Beta + Launch (months 3–5)**
- Closed beta: 15–30 hand-picked users from X audience + warm intros
- Charge from day 1 (no free beta)
- Generate 5–10 case studies / testimonials
- Product Hunt launch when beta validates
- IndieHackers product launch
- Reddit launch posts (3–4 subs, spaced, story-style)
- **Goal:** 30–60 paying customers, $2–4K MRR

**Phase 3 — Growth (months 5–12)**
- Compound X presence
- 10–15 comparison pages live and ranking
- 3–5 free tools shipping and ranking
- YouTube tutorials shipping (1–2/week)
- Newsletter sponsorships (3–5 placements)
- Affiliate program live
- G2 + Capterra listings with incentivized reviews
- **Goal:** 100–180 paying customers, $6–12K MRR

**Phase 4 — Compound (months 12–18)**
- SEO compounds (60%+ traffic organic)
- Word of mouth picks up
- Reviews flywheel accelerates
- **Goal:** 150–300 customers, $10–20K MRR

### Conversion Funnel Benchmarks

| Stage | Target |
|---|---|
| Visitor → signup | 2–5% (3% target) |
| Signup → activated (connected email, used product) | 30–50% (40% target) |
| Activated → paying within 14 days | 8–15% (10% target) |
| Monthly logo churn | <5% |
| Monthly revenue churn (net) | <3% |

### Weekly Metrics Dashboard

- New paying customers / week
- MRR added / week
- Visitor → signup conversion %
- Signup → paid within 14 days %
- Monthly logo churn %
- X follower growth / week
- Organic traffic growth (monthly)

If any number is off-track for 3 consecutive weeks → intervene.

---

## 11. Build Timeline

### Development Time Estimate

With **Claude Opus + VS Code workflow** + your stack experience:

| Scenario | Total time |
|---|---|
| Aggressive (extreme focus, minimal polish) | 12–14 weeks dev |
| Realistic (most likely) | 14–18 weeks dev |
| Pessimistic (OAuth delays, edge cases, scope creep) | 20–24 weeks dev |

**Add for shipping:** 2–3 weeks beta + 1–2 weeks launch prep

**Total start-to-launch:** **4–5.5 months realistic**

### Phase Breakdown

| Phase | Time | Output |
|---|---|---|
| Foundation + custom JWT auth + workspaces | 2-2.5 wks | App skeleton, multi-tenant data layer, auth working |
| Calendar OAuth + sync | 1 wk | Calendar integration |
| IMAP + Gmail sync | 2 wks | Email reading + classification |
| AI classification + auto-pipeline | 2 wks | Auto-organized deals |
| Pipeline UI + deal management | 1.5–2 wks | Kanban, timelines |
| AI follow-up drafts + reminders | 1.5 wks | Draft button + reminders firing |
| Voice memo + daily brief | 1 wk | Voice → notes, morning email |
| Slack integration | 1 wk | Slack DMs syncing |
| Browser extension (X + LinkedIn) | 2 wks | Chrome extension functional |
| Proposal generation system (react-pdf) | 2–3 wks | AI drafts, templates, PDF, e-sign, view tracking |
| Multi-user/team features + invite flow | 1.5 wks | Invite flow, roles, seat access |
| Dodo Payments (seat add-ons + LTD) + usage caps | 1–1.5 wks | Billing live, tier limits enforced (port from Opsler) |
| Marketing site + onboarding | 1–1.5 wks | Landing page, pricing, signup flow |
| WebSocket infrastructure | 0.5 wk (parallel) | Real-time updates working |
| Polish + closed beta + bug fixes | 2 wks | Beta-ready |

---

## 12. Open Decisions (Need Resolution)

1. **Product name + domain** — researching (direction: "sales" in name or founder-related identifier). Must land before marketing site goes live (Week 1–2). Tools: instantdomainsearch.com, namelix.com, leandomainsearch.com. Acceptable TLDs in order of preference: .com > .io / .ai > .co / .app.

### Resolved Decisions (for reference)

- ✅ **PDF library**: @react-pdf/renderer
- ✅ **Authentication**: Custom JWT-based (rolling own, Opsler-proven path)
- ✅ **Dodo Payments**: seat-based add-ons + LTD support confirmed
- ✅ **Pricing structure**: Option A (Free/Solo $49/Pro $99/Team $199 with bundled seats)
- ✅ **PDF approach**: react-pdf JSX components
- ✅ **Email strategy**: SES for platform, nodemailer+SMTP / Gmail API for user-sent
- ✅ **Gmail integration path**: IMAP + app password primary, OAuth with warning secondary
- ✅ **WebSockets from day one**: API Gateway WebSocket APIs

---

## 13. Lessons Carried Forward (From Opsler)

- **Use WebSockets from day one.** Retrofitting real-time updates is painful. Build connection management + DynamoDB session tracking from the start.
- **Cold email is slow for greenfield products.** Don't depend on it. Lead with X build-in-public + SEO.
- **Ship fast, perfect later.** Six months on Opsler perfecting a product before launch is the anti-pattern. Beta at week 14–16 with ugly UI is better than month 6 with polished UI and no users.
- **Charge from day one of beta.** Free beta = no urgency = no real validation signal.
- **Resist scope creep.** Locked spec is locked. New ideas → V2 backlog file, no exceptions.
- **Free tools as SEO lead magnets work.** Continue the Lighthouse + llms.txt + comparison page playbook from Opsler.
- **JWT auth is proven territory.** Custom JWT-based auth (built in Opsler) is faster + cheaper than external providers like Clerk when paired with Opus 4.7 code generation. Reuse patterns from Opsler.
- **Dodo Payments seat-based + LTD flows are proven.** Implementation patterns from Opsler can be ported directly. Add-on mechanism handles seat billing cleanly.

---

## 14. Risk Factors

### Technical Risks
- **Google OAuth verification delays** — file Week 1, IMAP path mitigates
- **Browser extension whack-a-mole with LinkedIn** — ongoing maintenance, not one-time
- **AI prompt iteration loops** — classification accuracy and tone matching require real iteration

### Business Risks
- **Folk adds proposal generation** — 3–6 month risk window; ship multi-channel + proposals fast
- **Attio expands downmarket** — long-term risk; founder positioning is the moat
- **Distribution consistency failure** — biggest indie SaaS killer; not strategy but execution

### Margin Risks
- **AI cost overruns** — strict per-workspace caps, model routing, prompt caching are mandatory
- **Dodo Payments seat billing limitations** — verify capability before locking; manual handling adds work

---

## 15. Action Items — This Week

1. **File Google OAuth verification application** for Calendar (sensitive scope, 4–6 week Google-side wait)
2. **Land product name + buy domain** — must precede marketing site
3. **Set up X account** if not already and post first build-in-public update
4. **Set up project repo + AWS account structure** (separate from Opsler — clean slate)
5. **Create V2 backlog file** — capture every new idea here, do not add to v1
6. **Port reusable patterns from Opsler**: JWT auth flow, Dodo Payments integration (seat-based + LTD), WebSocket connection management

---

## 16. Success Definition

### 12-Month Targets
- $6–10K MRR
- 100–150 paying customers
- <5% monthly logo churn
- 5K+ monthly organic visitors
- 5K+ X followers
- 20+ G2/Capterra reviews

### 18-Month Targets
- $10–15K MRR (primary goal achieved)
- 150–225 paying customers
- Sustainable organic engine (60%+ traffic organic)
- Optional: evaluate V2 expansion (proposals AI improvements, native call recording, BYOK Opus, mobile app)

---

## 17. North Star

This is an indie SaaS, not a venture company. Success = **steady $10K MRR with low churn, predictable growth, and a tool the customer genuinely loves.**

The scope is locked because focus is the single biggest competitive advantage available to a solo founder. Every feature outside this spec is a distraction from shipping. Every channel outside the locked plan is dilution.

Build fast. Ship ugly. Iterate based on real users. Don't relitigate decisions already made.

---

*End of locked specification.*
