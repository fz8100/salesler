# Salesler Pricing Implementation Guide

**Document version:** 2.0
**Last updated:** June 2026
**Status:** Replaces previous pricing (4-tier: Free/Solo/Pro/Team at $0/$49/$99/$199)
**New pricing:** 3-tier (Free/Solo/Team at $0/$49/$49-per-seat)

---

## Why This Document Exists

Pricing has been simplified from 4 tiers to 3 tiers since the codebase was implemented. The previous structure had:
- Free at $0
- Solo at $49/mo
- Pro at $99/mo (2 users included)
- Team at $199/mo for 5 users + $39 per additional seat

The new structure is:
- Free at $0
- Solo at $49/mo (1 user)
- Team at $49/seat/mo (2+ users, $98 minimum)

This document specifies exactly what features each tier includes, what limits apply, how upgrade triggers should be wired in the UI, and what needs to be updated in the codebase.

---

## 1. New Pricing Structure (Final, Locked)

### 1.1 Three Tiers

| Tier | Price | Users | For |
|------|-------|-------|-----|
| **Free** | $0/month | 1 | Solo founders getting started or evaluating |
| **Solo** | $49/month | 1 | Founders running active sales who want AI |
| **Team** | $49/seat/month (2+ users, $98 minimum) | 2+ | Teams with multiple sellers |

### 1.2 Pricing Math

**Team tier scales linearly:**
- 2 users: $98/month
- 3 users: $147/month
- 5 users: $245/month
- 10 users: $490/month
- 25 users: $1,225/month

**Annual billing discount:** 20%
- Solo annual: $39/month equivalent ($468/year)
- Team annual: $39/seat/month equivalent
- Annual plans paid upfront

**Trial:** 14-day Solo trial, no credit card required, can downgrade to Free at end

### 1.3 Payment Provider

Dodo Payments (Merchant of Record):
- Handles global VAT compliance
- Supports monthly and annual billing
- Friendlier to non-US founders than Stripe
- API integration pattern same as existing implementation

---

## 2. Feature Distribution by Tier

### 2.1 Limits (Quantitative Restrictions)

| Limit | Free | Solo | Team |
|-------|------|------|------|
| Users per workspace | 1 | 1 | 2+ (unlimited) |
| Active deals | 100 (Won/Lost don't count) | Unlimited | Unlimited |
| Total contacts | 1,000 | Unlimited | Unlimited |
| Companies | 500 | Unlimited | Unlimited |
| Gmail accounts | 1 | 3 | 5 per seat |
| Google Calendar accounts | 1 | 2 | 3 per seat |
| Pipelines | 1 | 3 | Unlimited |
| Workspaces | 1 | 1 | 3 |
| Storage | 1 GB | 10 GB | 50 GB per seat |
| Email history retention | 90 days | Unlimited | Unlimited |
| Slack channels connected | 1 | 5 | Unlimited |
| AI proposals per month | 0 | 25 | 100 per seat |
| Voice memos per month | 0 | 50 | 200 per seat |
| AI follow-up drafts | 0 | Unlimited | Unlimited |

### 2.2 Features Included

| Feature | Free | Solo | Team |
|---------|------|------|------|
| **CRM Core** | | | |
| Pipeline (Kanban, List, Table) | ✅ | ✅ | ✅ |
| Custom pipeline stages | ✅ | ✅ | ✅ |
| Multi-pipeline | ❌ | ✅ (3) | ✅ (unlimited) |
| Deal management | ✅ | ✅ | ✅ |
| Contacts & Companies CRM | ✅ | ✅ | ✅ |
| Deal detail timeline | ✅ | ✅ | ✅ |
| Universal search (⌘K) | ✅ | ✅ | ✅ |
| Saved filters/views | ✅ | ✅ | ✅ |
| **Multi-Channel Capture** | | | |
| Gmail integration (IMAP+SMTP) | ✅ | ✅ | ✅ |
| Google Calendar | ✅ | ✅ | ✅ |
| Slack integration | ✅ | ✅ | ✅ |
| Chrome extension | ✅ | ✅ | ✅ |
| X (Twitter) DM capture | ✅ | ✅ | ✅ |
| LinkedIn DM capture | ✅ | ✅ | ✅ |
| Aggregated inbox (4 channels) | ✅ | ✅ | ✅ |
| **AI Features** | | | |
| AI email classification | ❌ | ✅ | ✅ |
| Auto-built pipeline from email | ❌ (manual linking) | ✅ | ✅ |
| AI follow-up drafts | ❌ | ✅ | ✅ |
| AI proposal generation | ❌ | ✅ (25/mo) | ✅ (100/seat/mo) |
| AI daily morning brief | ❌ | ✅ | ✅ |
| Smart reminders / urgency ranking | ❌ | ✅ | ✅ |
| Voice memos with AI transcription | ❌ | ✅ (50/mo) | ✅ (200/seat/mo) |
| Brand voice tuning | ❌ | ✅ | ✅ |
| **Proposals** | | | |
| Manual proposals (template-based) | ✅ | ✅ | ✅ |
| AI proposal generation | ❌ | ✅ | ✅ |
| Public proposal viewer | ✅ | ✅ | ✅ |
| E-signature (HTML5 canvas) | ✅ | ✅ | ✅ |
| Real-time view tracking | ✅ | ✅ | ✅ |
| Signed PDF audit trail | ✅ | ✅ | ✅ |
| Custom branding on proposals | ❌ | ✅ | ✅ |
| **Team Features** | | | |
| Multiple users | ❌ | ❌ | ✅ |
| Shared pipeline visibility | ❌ | ❌ | ✅ |
| Team activity feed | ❌ | ❌ | ✅ |
| Lead routing | ❌ | ❌ | ✅ |
| Member roles (Owner/Member) | ❌ | ❌ | ✅ |
| Multi-workspace | ❌ | ❌ | ✅ (3) |
| Audit logging | ❌ | ❌ | ✅ |
| **Platform** | | | |
| Real-time updates (WebSocket) | ✅ | ✅ | ✅ |
| PWA mobile/desktop | ✅ | ✅ | ✅ |
| Push notifications | ✅ | ✅ | ✅ |
| Email notifications | ✅ | ✅ | ✅ |
| API access | ❌ | ❌ | ✅ |
| **Support** | | | |
| Documentation | ✅ | ✅ | ✅ |
| Community support | ✅ | ✅ | ✅ |
| Email support | ❌ | ✅ | ✅ |
| Priority support | ❌ | ❌ | ✅ |

### 2.3 What Changed from Previous Pricing

**Removed entirely:**
- "Pro" tier ($99/mo with 2 users) — collapsed into Solo (1 user) and Team (multi-user)

**Changed in Free tier:**
- Free tier no longer has Pro features like daily brief, voice memos
- AI is completely gated from Free tier (was: 0 AI proposals; now: 0 AI features at all)
- AI email classification removed from Free (manual deal linking only)

**Changed in Solo tier:**
- Now includes ALL AI features (previously some were Pro-only)
- AI proposals: 25/month (unchanged)
- Voice memos: 50/month (was Pro-only)
- Daily brief: included (was Pro-only)
- Smart reminders: included (was Pro-only)
- Brand voice tuning: included (was Pro-only)

**Changed in Team tier:**
- $49/seat with 2 user minimum (was: $199 flat for 5 users + $39/seat after)
- Cleaner linear pricing math
- All AI features at higher limits (100 proposals/seat vs 100 flat)
- Better value at smaller team sizes

---

## 3. Implementation Tasks

### 3.1 Database Schema Changes

**Tier enum update:**

Currently the database likely has tiers: `free | solo | pro | team`

Update to: `free | solo | team`

Migration needed:
```sql
-- Migrate existing Pro tier customers to Team tier
UPDATE workspaces 
SET tier = 'team', 
    seat_count = 2,
    monthly_amount = 98 
WHERE tier = 'pro';

-- Update tier enum to remove 'pro'
ALTER TYPE tier_enum DROP VALUE 'pro';
```

**Note:** If using DynamoDB, this is a data update rather than schema change. Update tier attribute on workspace records.

### 3.2 Pricing Configuration

Create a central pricing config (TypeScript constant or DB table):

```typescript
export const PRICING = {
  free: {
    name: 'Free',
    price: 0,
    annual_price: 0,
    user_limit: 1,
    seat_addon_price: null,
    limits: {
      active_deals: 100,
      total_contacts: 1000,
      companies: 500,
      gmail_accounts: 1,
      calendar_accounts: 1,
      pipelines: 1,
      workspaces: 1,
      storage_gb: 1,
      email_history_days: 90,
      slack_channels: 1,
      ai_proposals_per_month: 0,
      voice_memos_per_month: 0,
      ai_followup_drafts: 0,
    },
    features: {
      ai_email_classification: false,
      auto_built_pipeline: false,
      ai_follow_up_drafts: false,
      ai_proposal_generation: false,
      ai_daily_brief: false,
      smart_reminders: false,
      voice_memos: false,
      brand_voice_tuning: false,
      multi_pipeline: false,
      multi_workspace: false,
      audit_log: false,
      api_access: false,
      custom_proposal_branding: false,
      lead_routing: false,
      shared_pipeline: false,
      team_features: false,
    }
  },
  solo: {
    name: 'Solo',
    price: 49,
    annual_price: 39,
    user_limit: 1,
    seat_addon_price: null,
    limits: {
      active_deals: null, // unlimited
      total_contacts: null,
      companies: null,
      gmail_accounts: 3,
      calendar_accounts: 2,
      pipelines: 3,
      workspaces: 1,
      storage_gb: 10,
      email_history_days: null, // unlimited
      slack_channels: 5,
      ai_proposals_per_month: 25,
      voice_memos_per_month: 50,
      ai_followup_drafts: null, // unlimited
    },
    features: {
      ai_email_classification: true,
      auto_built_pipeline: true,
      ai_follow_up_drafts: true,
      ai_proposal_generation: true,
      ai_daily_brief: true,
      smart_reminders: true,
      voice_memos: true,
      brand_voice_tuning: true,
      multi_pipeline: true,
      multi_workspace: false,
      audit_log: false,
      api_access: false,
      custom_proposal_branding: true,
      lead_routing: false,
      shared_pipeline: false,
      team_features: false,
    }
  },
  team: {
    name: 'Team',
    price: 49, // per seat
    annual_price: 39, // per seat
    user_limit: null, // unlimited
    minimum_seats: 2,
    minimum_monthly_amount: 98, // 2 * 49
    seat_addon_price: 49,
    limits: {
      active_deals: null,
      total_contacts: null,
      companies: null,
      gmail_accounts_per_seat: 5,
      calendar_accounts_per_seat: 3,
      pipelines: null, // unlimited
      workspaces: 3,
      storage_gb_per_seat: 50,
      email_history_days: null,
      slack_channels: null,
      ai_proposals_per_seat_per_month: 100,
      voice_memos_per_seat_per_month: 200,
      ai_followup_drafts: null,
    },
    features: {
      ai_email_classification: true,
      auto_built_pipeline: true,
      ai_follow_up_drafts: true,
      ai_proposal_generation: true,
      ai_daily_brief: true,
      smart_reminders: true,
      voice_memos: true,
      brand_voice_tuning: true,
      multi_pipeline: true,
      multi_workspace: true,
      audit_log: true,
      api_access: true,
      custom_proposal_branding: true,
      lead_routing: true,
      shared_pipeline: true,
      team_features: true,
    }
  }
};
```

### 3.3 Feature Gate Function

Create a central function for feature access checks:

```typescript
// Check if a feature is available for a workspace's current tier
export function canUseFeature(workspace: Workspace, feature: FeatureKey): boolean {
  const tier = workspace.tier;
  return PRICING[tier].features[feature] === true;
}

// Check if a workspace is within usage limits
export function isWithinLimit(
  workspace: Workspace, 
  limit: LimitKey, 
  currentUsage: number
): boolean {
  const tier = workspace.tier;
  const tierLimit = PRICING[tier].limits[limit];
  if (tierLimit === null) return true; // unlimited
  return currentUsage < tierLimit;
}

// Get remaining quota for usage-based limits
export function getRemainingQuota(
  workspace: Workspace,
  limit: LimitKey,
  currentUsage: number
): number | null {
  const tier = workspace.tier;
  const tierLimit = PRICING[tier].limits[limit];
  if (tierLimit === null) return null; // unlimited
  return Math.max(0, tierLimit - currentUsage);
}
```

### 3.4 Backend Feature Gates

Apply feature gates at API endpoint level. Examples:

**AI proposal generation endpoint:**
```typescript
// POST /v1/proposals/generate-ai
async function generateAIProposal(req, res) {
  const workspace = await getWorkspace(req.userId);
  
  // Check tier access
  if (!canUseFeature(workspace, 'ai_proposal_generation')) {
    return res.status(403).json({
      error: 'FEATURE_NOT_AVAILABLE',
      message: 'AI proposal generation is a Solo plan feature',
      upgrade_url: '/billing/upgrade'
    });
  }
  
  // Check usage limit
  const monthlyUsage = await getAIProposalUsage(workspace.id);
  const limit = workspace.tier === 'solo' ? 25 : 100 * workspace.seat_count;
  
  if (monthlyUsage >= limit) {
    return res.status(403).json({
      error: 'USAGE_LIMIT_EXCEEDED',
      message: `Monthly limit of ${limit} AI proposals reached`,
      resets_at: '2026-07-01T00:00:00Z',
      upgrade_url: '/billing/upgrade'
    });
  }
  
  // Proceed with generation
  // ...
}
```

**Voice memo creation:**
```typescript
// POST /v1/voice-memos
async function createVoiceMemo(req, res) {
  const workspace = await getWorkspace(req.userId);
  
  if (!canUseFeature(workspace, 'voice_memos')) {
    return res.status(403).json({
      error: 'FEATURE_NOT_AVAILABLE',
      message: 'Voice memos are a Solo plan feature'
    });
  }
  
  const monthlyUsage = await getVoiceMemoUsage(workspace.id);
  const limit = workspace.tier === 'solo' ? 50 : 200 * workspace.seat_count;
  
  if (monthlyUsage >= limit) {
    return res.status(403).json({ error: 'USAGE_LIMIT_EXCEEDED', ... });
  }
  
  // Proceed
}
```

**Adding a Gmail account:**
```typescript
// POST /v1/integrations/gmail
async function connectGmail(req, res) {
  const workspace = await getWorkspace(req.userId);
  const currentAccounts = await getGmailAccounts(workspace.id);
  
  const limit = {
    free: 1,
    solo: 3,
    team: 5 * workspace.seat_count
  }[workspace.tier];
  
  if (currentAccounts.length >= limit) {
    return res.status(403).json({
      error: 'LIMIT_REACHED',
      message: `${workspace.tier} plan supports ${limit} Gmail account(s)`,
      current: currentAccounts.length,
      limit: limit
    });
  }
  
  // Proceed with OAuth flow
}
```

### 3.5 Frontend Feature Gates

Apply at component level using a centralized hook:

```typescript
// hooks/useFeatureAccess.ts
export function useFeatureAccess() {
  const workspace = useCurrentWorkspace();
  
  const canUse = (feature: FeatureKey): boolean => {
    return canUseFeature(workspace, feature);
  };
  
  const remaining = (limit: LimitKey, usage: number): number | null => {
    return getRemainingQuota(workspace, limit, usage);
  };
  
  return { canUse, remaining, workspace };
}
```

**Usage in components:**

```tsx
// In a component that shows AI Draft Reply button
function DealDetail({ deal }) {
  const { canUse } = useFeatureAccess();
  
  return (
    <div>
      {canUse('ai_follow_up_drafts') ? (
        <Button onClick={generateAIReply}>Draft AI Reply</Button>
      ) : (
        <Button onClick={() => showUpgradeModal('ai_follow_up_drafts')}>
          <LockIcon /> Draft AI Reply (Solo)
        </Button>
      )}
    </div>
  );
}
```

### 3.6 Upgrade Trigger UX

Every locked feature should show an upgrade prompt when clicked.

**Standard upgrade modal pattern:**

```tsx
function UpgradeModal({ feature, isOpen, onClose }) {
  const featureInfo = FEATURE_INFO[feature];
  
  return (
    <Modal isOpen={isOpen} onClose={onClose}>
      <div className="upgrade-modal">
        <Icon name={featureInfo.icon} />
        <h2>{featureInfo.title}</h2>
        <p>{featureInfo.description}</p>
        
        {/* Preview of feature value */}
        <div className="feature-preview">
          {featureInfo.previewComponent}
        </div>
        
        <div className="pricing-cta">
          <h3>Available in {featureInfo.tier} plan</h3>
          <p>${featureInfo.price}/month</p>
          
          <Button onClick={startTrial} primary>
            Try 14 days free
          </Button>
          <Button onClick={goToBilling} secondary>
            View pricing details
          </Button>
        </div>
      </div>
    </Modal>
  );
}
```

**Feature info constants:**

```typescript
const FEATURE_INFO = {
  ai_follow_up_drafts: {
    title: 'AI Follow-up Drafts',
    description: 'Generate contextual follow-up emails in your brand voice. Save 15 minutes per email.',
    icon: 'sparkles',
    tier: 'Solo',
    price: 49,
    previewComponent: <FollowUpExample />,
  },
  ai_proposal_generation: {
    title: 'AI Proposal Generation',
    description: 'Turn a brief into a complete proposal in 90 seconds. E-sign included.',
    icon: 'document-text',
    tier: 'Solo',
    price: 49,
    previewComponent: <ProposalExample />,
  },
  // ... etc for each feature
};
```

### 3.7 Specific Upgrade Trigger Points

These are the exact moments where users encounter limits and should see upgrade prompts:

**AI features (when free user clicks):**
- "Draft AI Reply" button → Show upgrade modal for ai_follow_up_drafts
- "Generate AI Proposal" button → Show upgrade modal for ai_proposal_generation
- "View Daily Brief" section → Show locked state with upgrade prompt
- "Record Voice Memo" button → Show upgrade modal for voice_memos
- "Smart Reminders" tab → Show locked state with description

**Limit hits:**
- Free user creates 101st active deal → Modal: "You've hit the 100 active deal limit. Mark deals as Won/Lost to free up space, or upgrade to Solo for unlimited."
- Free user adds 1,001st contact → Modal: "Contact limit reached. Upgrade to Solo for unlimited contacts."
- Free user tries to add 2nd Gmail account → Modal: "Free supports 1 Gmail account. Upgrade to Solo for 3 accounts."
- Free user tries to create 2nd pipeline → Modal: "Multi-pipeline is a Solo plan feature."

**Feature attempts:**
- Free user clicks "Brand voice tuning" in settings → Locked state
- Free user clicks "Multi-workspace" → Modal: "Multi-workspace is available in Team plan."
- Free user clicks "Audit log" → Locked state
- Solo user clicks "Invite teammate" → Modal: "Team plan starts at $98/month for 2 users. Want to upgrade?"

**Usage limit warnings (Solo tier):**
- At 20/25 AI proposals: Soft warning, "5 AI proposals remaining this month"
- At 25/25: Block with message "Monthly limit reached. Resets [date]. Upgrade to Team for more."
- Same pattern for voice memos (50/month)

### 3.8 Billing Page Updates

The billing page must show the new 3-tier structure.

**Current plan display:**
- Show tier badge (Free, Solo, Team)
- Current monthly amount
- Next billing date
- Seat count (for Team)
- Add/remove seats (for Team)

**Upgrade flow:**

From Free to Solo:
1. User on /billing or upgrade trigger
2. Show Solo plan card with features
3. "Start 14-day trial" or "Upgrade now"
4. Trial: no card required, expires after 14 days
5. Upgrade: card collected via Dodo Payments
6. On success: workspace.tier = 'solo', features unlock immediately

From Solo to Team:
1. User clicks "Invite teammate" or visits billing
2. Show Team plan card with seat-based pricing
3. Default: 2 seats minimum ($98/month)
4. Card collected (if not already on file)
5. On success: workspace.tier = 'team', seat_count = 2
6. User can then invite second member

Adding seats (Team):
1. Owner clicks "Add seat" or invites past current seat count
2. Show: "Adding a seat increases your monthly bill by $49"
3. Confirm
4. Dodo Payments updates subscription
5. workspace.seat_count += 1

Removing seats (Team):
1. Owner removes a team member
2. Show: "Removing this user will reduce your monthly bill by $49"
3. Confirm
4. Dodo Payments updates subscription
5. workspace.seat_count -= 1
6. Cannot reduce below 2 seats (minimum for Team)

Downgrade (Team → Solo):
1. Must first remove all members except owner
2. Then user can downgrade to Solo
3. Confirm: "Your team features will be disabled"
4. Dodo Payments adjusts subscription

### 3.9 Trial Logic

**14-day Solo trial:**
- No credit card required
- Available to any Free user once per workspace
- Trial expires automatically after 14 days
- 3 days before expiration: email reminder
- 1 day before: in-app notification
- Day of expiration: workspace.tier resets to 'free'
- User can extend trial (optional, requires CC)

**Trial state tracking:**
```typescript
workspace = {
  tier: 'solo',
  is_trial: true,
  trial_started_at: '2026-06-15T10:00:00Z',
  trial_expires_at: '2026-06-29T10:00:00Z',
  trial_extended_once: false,
}
```

**Trial expiration behavior:**
- All Solo features become locked
- Existing data preserved
- AI proposals/voice memos count resets
- Workspace downgrades to Free
- Show: "Your trial ended. Subscribe to continue with Solo features."

### 3.10 Pricing Page UI

The pricing page (marketing site) needs full rebuild with new structure.

**Hero section:**
- "Simple pricing. Powerful sales OS."
- 3 plan cards: Free, Solo, Team
- Monthly/Annual toggle (20% discount on annual)

**Free card:**
- $0/month
- "Start free, no credit card"
- Key features bullet list (top 5-7)
- "Get started" CTA → /signup

**Solo card (recommended):**
- $49/month or $39/month annual
- "For founders running active sales"
- Key features (top 5-7)
- "Try 14 days free" CTA → /signup with Solo trial
- Visual highlight as recommended

**Team card:**
- $49/seat/month or $39/seat annual
- "$98/month minimum (2 seats)"
- Slider: "How many seats?" → Shows price
- "Start with Solo" CTA (if already Solo, show "Upgrade to Team")
- Linear pricing visualization

**Full comparison table below:**
Comprehensive feature comparison matching Section 2.2 of this doc.

**FAQ section:**
- "What happens after the trial?"
- "Can I downgrade?"
- "How does annual billing work?"
- "What if I exceed AI usage limits?"
- "Is there a discount for non-profits?"
- "Do you support team purchases via invoice?"

### 3.11 In-App Pricing Modals

When showing pricing inside the app (after limit hit, etc.):
- Same structure as marketing page but more compact
- Pre-selected plan based on context (Solo if Free user, Team if Solo user)
- One-click upgrade flow (card already on file for paid users)

---

## 4. Migration Plan for Existing Users

If Salesler has any existing customers on the old 4-tier system:

### 4.1 Grandfathering

Existing customers should be grandfathered into equivalent new tiers:

| Old Tier | New Tier | Notes |
|----------|----------|-------|
| Free | Free | No change |
| Solo ($49) | Solo ($49) | No change |
| Pro ($99, 2 users) | Team ($98, 2 users) | Same effective price |
| Team ($199, 5 users) | Team ($245, 5 users) | $46/month increase OR grandfather |

**Recommended approach:**
- Grandfather all existing Pro/Team users at their current price for 12 months
- Communicate change with 30 days notice
- After 12 months, transition to new pricing

### 4.2 Communication

Email to existing customers:

> Subject: Salesler pricing simplification — your plan
>
> Hi [name],
>
> We're simplifying Salesler pricing to three plans:
> - Free
> - Solo at $49/month
> - Team at $49 per seat (2+ users)
>
> What this means for you:
> - You're currently on [old plan] at $[amount]/month
> - You'll automatically transition to [new plan] at $[amount]/month
> - All your features remain available
> - [Specific changes for their plan]
>
> No action needed. Your plan continues as-is.
>
> Questions? Reply to this email.

### 4.3 Migration Script

```typescript
async function migratePricing() {
  const workspaces = await db.workspaces.find({ tier: { $in: ['pro', 'team'] } });
  
  for (const ws of workspaces) {
    if (ws.tier === 'pro') {
      // Migrate to Team with 2 seats
      await db.workspaces.update(ws.id, {
        tier: 'team',
        seat_count: 2,
        monthly_amount: 98,
        legacy_tier: 'pro', // for reporting
        migrated_at: new Date(),
      });
    } else if (ws.tier === 'team') {
      // Keep on Team but recalculate seat-based pricing
      // Grandfather at current price for 12 months
      await db.workspaces.update(ws.id, {
        legacy_pricing_until: addMonths(new Date(), 12),
      });
    }
  }
}
```

---

## 5. Marketing Site Updates Required

### 5.1 Pages to Update

1. **Homepage:** Pricing section preview (3 plans)
2. **Pricing page** (`/pricing`): Full new structure
3. **Features page** (`/features`): Update tier badges on features
4. **Compare page** (`/compare`): Update comparisons with competitors using new pricing
5. **FAQ page**: Pricing-related questions

### 5.2 Copy Updates Required

Search for these terms in marketing copy and update:
- "Pro plan" → references should map to Team or remove
- "$99" → outdated price
- "$199" → outdated price
- "starting at $49" → still correct
- "4 plans" → "3 plans"

### 5.3 SEO Considerations

- Update meta descriptions on pricing page
- Update structured data (SoftwareApplication schema with pricing)
- Verify pricing in Google Search Console after update
- Update any "[product] alternatives" pages that reference Salesler pricing

---

## 6. Edge Cases and Error Handling

### 6.1 What if a user is at limit and trying to import?

Scenario: Free user with 95 deals tries to import a CSV with 50 contacts/deals.

**Behavior:**
- Pre-import check shows: "Import would exceed your 100 deal limit. You can import 5 more, or upgrade to Solo."
- Allow partial import (up to limit) with confirmation
- Or block import entirely with upgrade prompt
- Recommended: partial import with clear messaging

### 6.2 What if Team workspace has only 1 user?

Edge case: Team workspace where second user was removed.

**Behavior:**
- Cannot exist below 2 seats minimum
- If single user remains: prompt to either downgrade to Solo OR add another member
- Don't allow indefinite Team-tier with 1 seat
- Grace period: 14 days to add member or downgrade

### 6.3 What if billing fails?

Standard Dodo Payments failure handling:
- First failure: retry in 24 hours
- Second failure: retry in 48 hours
- Third failure: pause subscription, downgrade to Free
- Email user at each stage
- Preserve data through downgrade
- Allow easy resubscribe

### 6.4 What if user has data exceeding new lower tier limits?

Scenario: Solo user downgrades to Free but has 500 active deals.

**Behavior:**
- Allow downgrade (don't block)
- Set state: "over_limit" 
- User can still view all deals
- Cannot create new deals until under limit
- Can manually archive/close deals to get under limit
- Show clear messaging: "You're 400 deals over your Free tier limit. Mark deals as Won/Lost or upgrade."

### 6.5 What about annual billing mid-month upgrades?

Scenario: User on annual Solo upgrades to Team mid-month.

**Behavior:**
- Calculate prorated credit for remaining Solo time
- Apply credit to Team subscription
- Annual Solo refund (prorated) issued
- New annual Team subscription starts
- Dodo Payments handles this if configured correctly

---

## 7. Testing Checklist

Before deploying pricing changes:

### 7.1 Functional Testing

- [ ] New user signup defaults to Free tier
- [ ] Free user can create 100 deals, blocked at 101
- [ ] Free user can add 1,000 contacts, blocked at 1,001
- [ ] Free user cannot use any AI features
- [ ] Free user can use X/LinkedIn DM capture
- [ ] Solo trial start works
- [ ] Solo trial expires correctly after 14 days
- [ ] Trial extension flow works (if implemented)
- [ ] Upgrade from Free to Solo with card works
- [ ] Solo user can use all AI features within limits
- [ ] AI proposal limit hit at 25/month
- [ ] Voice memo limit hit at 50/month
- [ ] Solo user blocked from adding 2nd user
- [ ] Solo to Team upgrade works
- [ ] Team minimum 2 seats enforced
- [ ] Adding/removing seats updates billing correctly
- [ ] Team cannot reduce below 2 seats
- [ ] Downgrade Team → Solo requires removing members first
- [ ] Annual billing 20% discount applied correctly
- [ ] Billing failures handled gracefully

### 7.2 UI/UX Testing

- [ ] All locked features show upgrade prompts when clicked
- [ ] Upgrade modals show correct tier and price
- [ ] Pricing page shows 3 tiers correctly
- [ ] Annual/monthly toggle works
- [ ] Limit warnings appear before limits hit
- [ ] Trial countdown visible to user
- [ ] Settings page reflects current tier accurately

### 7.3 Edge Case Testing

- [ ] User with data exceeding new limits can still access (read-only)
- [ ] Migration of existing Pro users to Team works
- [ ] Grandfathered users see correct pricing
- [ ] Partial CSV import respects limits
- [ ] Team workspace with 1 user shows error/prompt

### 7.4 Backend Testing

- [ ] All API endpoints have feature gates
- [ ] Rate limiting works correctly
- [ ] Usage counters reset at month boundary
- [ ] Webhook from Dodo Payments updates tier correctly
- [ ] Workspace tier changes propagate to all features

---

## 8. Rollout Plan

### 8.1 Phase 1: Backend (Week 1)

- Update pricing configuration
- Implement feature gate functions
- Update all API endpoints with gates
- Add usage tracking
- Run migration script for existing users (if any)
- Update Dodo Payments integration

### 8.2 Phase 2: Frontend (Week 2)

- Update billing page
- Add upgrade modals at all trigger points
- Update settings to show new tier info
- Add usage indicators (X of Y used)
- Trial state management

### 8.3 Phase 3: Marketing Site (Week 2-3, parallel)

- Update pricing page
- Update feature pages with new tier badges
- Update homepage pricing section
- Update FAQ
- Update any references to old pricing

### 8.4 Phase 4: Testing (Week 3)

- Full test suite execution
- Beta tester validation
- Bug fixes

### 8.5 Phase 5: Communication (Week 4)

- Email existing customers about changes
- Update help docs
- Post in any communities (Reddit, etc.) about simplification
- Update help center articles

### 8.6 Phase 6: Launch (Week 4)

- Deploy backend changes
- Deploy frontend changes
- Deploy marketing site
- Monitor for issues
- Respond to support tickets

---

## 9. Success Metrics

Track after rollout:

- Conversion rate Free → Solo (target: 3-5%)
- Conversion rate Solo → Team (target: 8-12% within 6 months)
- Trial start rate from Free users
- Trial conversion rate (target: 15-25%)
- Average revenue per customer
- Churn by tier
- Support ticket volume related to pricing (should decrease with simpler structure)

---

## 10. Open Questions

Resolve before implementation:

1. Do existing Pro tier customers (if any) get grandfathered indefinitely or for 12 months?
2. Should there be a special "founding member" discount for first 100 customers?
3. Should annual billing collect upfront or first month + commitment?
4. How to handle workspace owners who try to downgrade with active data over limits?
5. Should AI usage limits reset on calendar month or rolling 30 days from signup?
6. What happens to AI proposals/voice memos already generated when limit was higher (e.g., if user downgrades)?
7. Should the pricing page show a "compare to HubSpot" calculator?

---

## 11. Reference: Quick Lookup Table

For Claude CLI implementation reference:

| Question | Answer |
|----------|--------|
| Free tier user limit | 1 |
| Free tier active deal limit | 100 |
| Free tier contact limit | 1,000 |
| Free tier AI proposals | 0 (locked) |
| Free tier voice memos | 0 (locked) |
| Solo tier price | $49/month |
| Solo tier AI proposals | 25/month |
| Solo tier voice memos | 50/month |
| Solo tier users | 1 |
| Solo annual price | $39/month equivalent |
| Team tier price | $49 per seat per month |
| Team tier minimum seats | 2 |
| Team tier minimum monthly cost | $98 |
| Team annual price | $39 per seat per month equivalent |
| Team tier AI proposals | 100 per seat per month |
| Team tier voice memos | 200 per seat per month |
| Trial length | 14 days |
| Trial requires card | No |
| Annual discount | 20% off |
| Payment provider | Dodo Payments |
| Workspaces in Free | 1 |
| Workspaces in Solo | 1 |
| Workspaces in Team | 3 |
| Storage Free | 1 GB |
| Storage Solo | 10 GB |
| Storage Team | 50 GB per seat |
| Email history Free | 90 days |
| Email history Solo/Team | Unlimited |

