# Feature: Brand Voice Tuning

**Category:** AI / Customization
**Tier availability:** Solo, Pro, Team (Free uses default neutral voice)
**Status:** v1
**Build sprint:** Sprint 6
**Related screens:** Screen 18 (Workspace Settings → Brand Voice tab)
**Dependencies:** Workspace Management, AI features (17, 18, 15, 22 consume this)

---

## Overview

Workspace-level configuration that shapes how AI writes in the user's voice. Fed into every AI prompt that generates content for the user (follow-up drafts, proposals, daily brief, reminders). The difference between "AI-generated and obvious" vs "sounds like me."

## Goals

- **User:** AI output sounds authentic; doesn't need re-writing every time
- **Differentiation:** No CRM lets users tune AI voice this granularly
- **Technical:** One config feeds all AI features consistently

## User Stories

- As a user, I want AI drafts to sound like me, not a generic assistant
- As a user, I want to provide sample writing for the AI to mimic
- As a user, I want to set high-level tone (formal/casual) easily
- As a user, I want different tones for different contexts (V2; v1 = single workspace voice)

## Detailed Behavior

### Configuration UI (Settings → Workspace → Brand Voice tab)

Three configuration approaches, used together:

#### 1. Tone Selector (Quick Setup)
Preset tone options (radio):
- **Professional** (default for Solo/Pro)
- **Friendly** (warm, conversational)
- **Casual** (informal, occasional humor)
- **Formal** (corporate, conservative)
- **Custom** (use description below)

#### 2. Description (Optional, Free-form)
Textarea (max 500 chars): "Describe how you write..."
Examples:
- "I'm direct and concise. I use data when possible. I never use exclamation points."
- "Friendly but professional. I make small jokes occasionally. Plain English, no jargon."
- "Formal and detailed. I always reference next steps explicitly."

#### 3. Sample Writing (Strongly Recommended)
Three sample emails the user has written. Pasted in textareas.
- "Paste 3 emails you've recently written to clients or prospects."
- AI uses these as style reference (more powerful than description)

### Auto-Detection (V1.5; not in v1)
Option: "Let AI analyze my Sent folder for voice patterns" → analyzes 20-30 sent emails → suggests description + tone

### Industry & Context Fields (Optional)
- Industry: dropdown (Software, Consulting, Agency, Coaching, Real Estate, Other)
- Target customer type: text input
These add context to prompts (e.g., "writing for B2B SaaS customers")

### How It's Used
Every AI prompt that generates user-facing content includes brand voice as cached system context:

```
Brand voice context (added to all AI prompts):
- Tone: {selected_tone}
- Description: {user_description}
- Industry: {industry}
- Sample 1: {sample_email_1}
- Sample 2: {sample_email_2}
- Sample 3: {sample_email_3}
```

Cached via Anthropic prompt caching (90% cost reduction; this context is static per workspace).

### Free Tier Behavior
- No brand voice editing; uses "Professional (neutral)" preset
- Upgrade prompt in settings

## Acceptance Criteria

### UI
- [ ] Tone selector with 5 presets + Custom
- [ ] Description textarea, 500-char limit, live counter
- [ ] 3 sample writing textareas, 2000 chars each
- [ ] Industry dropdown
- [ ] Auto-save on blur (1s debounce)
- [ ] Preview button: generates sample paragraph showing current voice (for user to feel the output)
- [ ] Reset to default button

### Application
- [ ] All AI features (17, 18, 15, 22) include brand voice in prompts
- [ ] Prompt caching used for brand voice block (cost optimization)
- [ ] Changes apply to NEW AI generations within 1 min (cache invalidates)
- [ ] In-flight generations use old voice (acceptable)

### Quality Validation
- [ ] Different tones produce visibly different output (manual test)
- [ ] Description influences output (testable with extreme descriptions)
- [ ] Sample writing influences output (especially for unusual styles)
- [ ] Preview button generates representative sample

### Tier Gating
- [ ] Free: settings UI shows preset only, no editing
- [ ] Solo+: full editing

### Permissions
- [ ] All workspace members can edit brand voice (collaborative; common ICP is "all team members write similarly")
- [ ] V2 could add per-user override; v1 = workspace-level only

### Performance
- [ ] Settings save: <300ms
- [ ] Preview generation: <5s
- [ ] No measurable latency added to AI features (caching handles it)

## API Contracts

```
GET /api/workspace/brand-voice
Response: {
  tone: 'professional' | 'friendly' | 'casual' | 'formal' | 'custom',
  description?: string,
  samples: [string, string, string],
  industry?: string,
  customerType?: string,
  lastUpdatedAt
}

PATCH /api/workspace/brand-voice
Request:  { ...fields }
Response: { brandVoice, cacheInvalidatedAt }

POST /api/workspace/brand-voice/preview
Request:  { context: 'email' | 'proposal' | 'reminder' }
Response: streaming SSE preview text
# Generates a sample showing what AI output looks like with current settings

POST /api/workspace/brand-voice/reset
Response: { brandVoice: defaults }

# V1.5
POST /api/workspace/brand-voice/auto-detect
Response: streaming progress, returns suggested settings based on sent emails
```

## Data Model

```
BrandVoice (stored in Workspace.settings.brandVoice)
Attributes:
  - tone: enum
  - description: string (max 500)
  - samples: [string, string, string] (max 2000 each)
  - industry: string
  - customerType: string
  - lastUpdatedAt
  - cacheKey: hash of all above — used for Anthropic prompt cache key

# Stored as nested attribute in Workspace record (Feature 03)
# Not a separate DynamoDB item
```

## Edge Cases

- **User pastes very long samples:** truncate to 2000 chars; show character counter
- **User pastes sensitive samples (containing client names, $$):** v1 stores as-is; warn user "this content is sent to AI"
- **User selects "Custom" tone but leaves description empty:** fall back to "Professional"
- **All fields empty:** use default "Professional, neutral, no specific samples"
- **Sample writing in foreign language:** AI handles; multilingual brand voice works
- **Conflicting tone + description (e.g., tone=Formal, description="be casual"):** description wins (more specific)
- **Cache invalidation race:** if user edits brand voice while AI generation in flight, in-flight uses old; acceptable

## Testing Steps

### Test 1: Apply Tone Change
1. Workspace brand voice = "Friendly"
2. Generate AI follow-up draft → note tone
3. Change to "Formal"
4. Generate another draft on different deal
5. Verify: noticeably different tone

### Test 2: Sample Writing Influence
1. Pre-set samples: very unique style (e.g., "I always start with 'Hey there' and end with 'Cheers'")
2. Generate AI draft
3. Verify: output mimics quirks from samples
4. Remove samples, regenerate
5. Verify: output reverts to generic tone

### Test 3: Description Override
1. Tone = "Professional"
2. Description = "Be playful with emojis"
3. Generate draft
4. Verify: emojis appear despite Professional tone selection

### Test 4: Cache Behavior
1. Change brand voice
2. Within 1 min, generate AI content
3. Verify: new content reflects new voice
4. Check Anthropic API costs: subsequent generations with same voice should be cached (cheaper)

### Test 5: Preview Generation
1. Click "Preview" → "email" context
2. Verify: sample paragraph streams in
3. Reads like user's preferences

### Test 6: Tier Gate
1. Free user opens settings → Brand Voice
2. Verify: read-only with upgrade CTA
3. Tone selector shows "Professional" locked

### Test 7: Permissions
1. Member user edits brand voice
2. Verify: changes apply workspace-wide
3. Verify: notification to owner (V1.5; v1 just allows)

## Performance Targets

- Settings save: <300ms
- Preview generation: <5s (Sonnet stream)
- Brand voice cache hit rate: >90% on AI calls within workspace

## Out of Scope (v2+)

- Per-user brand voice (each member their own) — v2
- Context-specific tones (email vs proposal vs reminder) — v2
- Auto-detect from sent emails — v1.5
- Industry-specific templates (e.g., legal = formal preset) — v2
- A/B test different voices on real prospects (which gets more replies) — v3+
- "Translate to my voice" mode (paste anything → rewrite in my voice) — v2
- Vocabulary preferences (preferred words/phrases, banned words) — v2
- Voice cloning from voice memos — v3+

## Notes

- **Sample writing is MUCH more powerful than description** for shaping AI output. Encourage users to fill samples.
- **Prompt caching is essential** — without it, brand voice tokens are added to every call at full cost
- **Onboarding should prompt for samples** when user upgrades to Solo (V1.5)
- **Default tone "Professional" is conservative** — many users won't customize; default must be acceptable
- **Brand voice is the difference between "AI draft" and "feels like me":** invest in quality here
- **Reuse Opsler:** workspace settings storage patterns
