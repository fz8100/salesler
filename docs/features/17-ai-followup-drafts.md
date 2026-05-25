# Feature: AI Follow-up Drafts

**Category:** AI / Communications
**Tier availability:** Solo, Pro, Team (not Free — Free uses templates)
**Status:** v1
**Build sprint:** Sprint 3
**Related screens:** Screen 10 (Deal Detail), 11 (Inbox)
**Dependencies:** Aggregated Inbox, Deal Detail, Brand Voice Tuning, Sonnet 4.5

---

## Overview

AI generates context-aware follow-up emails (or Slack replies) tailored to the specific conversation, deal stage, and the user's brand voice. One-click "Draft reply" → AI streams a draft → user edits → sends.

## Goals

- **User:** Reduce "what should I write?" friction from 5 min to 30 seconds
- **Business:** Adoption gateway to Pro tier; high-value daily-use feature
- **Differentiation:** Better drafts than generic ChatGPT due to deal context awareness

## User Stories

- As a user, I want AI to draft a reply that sounds like ME (not generic)
- As a user, I want to adjust tone (more formal, more casual, shorter)
- As a user, I want the AI to know what happened earlier in the conversation
- As a user, I want to send drafts in <30 seconds total

## Detailed Behavior

### Trigger Points
- **Inbox conversation:** "Draft Reply" button in conversation detail
- **Deal Timeline:** "Draft Reply" button on email activities
- **Daily Brief card:** Quick "Draft Reply" action
- **Needs Attention card:** Quick action

### Generation Flow
1. User clicks "Draft Reply"
2. Modal opens with streaming AI response
3. User can:
   - Edit inline
   - Regenerate with adjustments
   - Pick tone variant (Formal / Friendly / Casual)
   - Pick length (Short / Medium / Long)
4. User clicks Send → uses connected Gmail/Slack to send
5. New activity added to deal timeline + conversation thread

### Context Used by AI
- **Conversation history:** last 5-10 messages in this thread
- **Deal context:** name, stage, value, recent activity summary
- **Contact info:** name, role, company
- **Brand voice:** workspace tone settings (Feature 23)
- **User signature:** auto-appended (configurable)

### Tone Variants
- **Formal:** "Hi [Name], thank you for your time on..."
- **Friendly:** "Hey [Name], appreciate you taking the time..."
- **Casual:** "Hey [Name], quick one..."

User can save preferred default in workspace settings.

### Refinement Actions
Below draft, quick action buttons:
- "Make shorter"
- "Make longer"
- "More formal"
- "More casual"
- "Address objection: [text input]"
- "Regenerate"

### Send Modes
- **Send now** — immediate send via Gmail/Slack
- **Save as draft** — saved in app for later (V1.5)
- **Schedule send** — V2

## Acceptance Criteria

### Generation
- [ ] AI draft streams within 2s of clicking "Draft Reply"
- [ ] Draft references actual conversation context (not generic)
- [ ] Brand voice tone applied if configured
- [ ] Signature auto-appended
- [ ] Draft generated in <8s total

### Modal UX
- [ ] Editor pre-populated with streaming AI content
- [ ] Inline editing works during streaming (cursor management)
- [ ] Tone/length toggles trigger regeneration
- [ ] Refinement actions trigger targeted edits, not full regenerate
- [ ] Cancel/Close discards draft (with confirmation if edited)

### Send
- [ ] Send button routes to correct channel (Gmail SMTP / Slack chat.postMessage)
- [ ] On success: modal closes, activity added to timeline
- [ ] On failure: error shown, draft preserved

### Tier Gating
- [ ] Free: "Draft Reply" button shows "Upgrade to Solo" modal
- [ ] Solo+: full AI drafting

### Context Quality
- [ ] AI references specific previous messages (proves it read context)
- [ ] References deal-specific data (value, stage) appropriately
- [ ] Doesn't repeat sender's most recent message back to them

### Cost & Performance
- [ ] Generation cost: <$0.02 per draft (Sonnet with caching)
- [ ] Streaming latency: first token <2s
- [ ] Total generation: <8s

## API Contracts

```
POST /api/ai/draft-followup
Request:  {
  conversationId,
  dealId?,           # optional, for added context
  tone?: 'formal' | 'friendly' | 'casual',
  length?: 'short' | 'medium' | 'long',
  refinement?: string  # specific instruction for regeneration
}
Response: streaming SSE
  event: token       data: { text: '...' }
  event: complete    data: { fullText, usage }
  event: error       data: { message }

POST /api/ai/refine-draft
Request:  {
  currentDraft: string,
  conversationId,
  action: 'shorter' | 'longer' | 'formal' | 'casual' | 'address_objection',
  objectionText?: string
}
Response: streaming SSE (refined draft)

POST /api/inbox/conversations/[id]/send-draft
Request:  { body, subject? }
Response: { messageId }
# Routes through Gmail/Slack send pipeline
```

## Data Model

```
# No new tables; uses existing Conversation, Activity, Deal records
# Drafts not persisted in v1 (saved-draft feature is V1.5)
```

## AI Prompt

```
System: You are drafting a sales follow-up email for a founder.

CRITICAL RULES:
- Match the user's brand voice (provided in context).
- Be brief by default (3-5 sentences) unless told otherwise.
- Reference specific things from the conversation (prove you read it).
- No corporate jargon. No "I hope this email finds you well." No "Per my last email."
- End with one clear ask, question, or next step.
- Output PLAIN TEXT email body only — no subject line, no signature, no markdown.

Tone variant: {tone}
Length: {length}

Workspace brand voice:
{brand_voice_description}
Sample previous emails by this user (to mimic style):
{sample_user_writing_3_examples}

User's name: {user_first_name}

Conversation context:
Prospect: {prospect_name} at {company}
Deal: {deal_name}, stage: {stage}, value: {value}

Last 5 messages in thread:
{thread_messages}

{refinement_instruction_if_any}

Write the reply now.

Model: Sonnet 4.5
Max tokens: 600
Temperature: 0.5
Prompt caching: yes (system prompt + brand voice + user samples = cached)
Streaming: yes
```

## Edge Cases

- **No conversation history (cold outreach):** AI uses deal context + contact info; draft is intro-style
- **Sensitive topic in thread (pricing dispute, complaint):** AI handles tactfully; may suggest user review carefully
- **AI generates inappropriate content:** rare, but Anthropic safety filters apply
- **User edits draft heavily, then refines:** refinement uses edited version as base, not original
- **Conversation in non-English:** Sonnet 4.5 handles multilingual; preserve language of thread
- **AI references hallucinated facts:** mitigate via prompt; user catches in editing; not a blocker
- **Streaming connection drops mid-generation:** show partial draft, "Reconnect" or "Regenerate"
- **User clicks Send before fully streamed:** disabled until streaming completes

## Testing Steps

### Test 1: Basic Draft Generation
1. Open deal with 3-message email thread
2. Click "Draft Reply"
3. Verify: modal opens, AI draft streams in
4. Verify: draft references specific points from thread
5. Verify: brand voice tone visible

### Test 2: Tone Variants
1. Generate draft with Friendly tone → note opening
2. Switch to Formal → regenerate
3. Verify: visibly different tone, structure
4. Switch to Casual → regenerate
5. Verify: another shift

### Test 3: Length Control
1. Generate Short → ~2-3 sentences
2. Switch to Long → ~6-8 sentences
3. Verify: lengths roughly correct

### Test 4: Refinement
1. Generated draft is 5 sentences
2. Click "Make shorter"
3. Verify: re-generation produces shorter draft preserving key points
4. Click "Address objection: pricing too high"
5. Verify: refined draft addresses pricing concern

### Test 5: Send
1. Draft generated, user edits slightly
2. Click Send
3. Verify: email sent via Gmail SMTP
4. Verify: new activity in deal timeline
5. Verify: thread updated in conversation

### Test 6: Tier Gate
1. Free user clicks "Draft Reply"
2. Verify: upgrade modal shown, no AI call made
3. Upgrade to Solo
4. Retry — works

### Test 7: Streaming Interruption
1. Start generation
2. Disconnect network mid-stream
3. Verify: partial draft visible, error toast
4. Reconnect, click Regenerate
5. Verify: fresh stream completes

### Test 8: Brand Voice Application
1. Workspace brand voice: "Friendly, uses humor, mentions data when possible"
2. Generate draft
3. Verify: visible humor/friendliness/data
4. Change brand voice to "Formal, concise, no humor"
5. Regenerate
6. Verify: different style

## Performance Targets

- First token latency: <2s
- Full draft generation: <8s
- Refinement: <5s
- Cost: <$0.02 per draft

## Out of Scope (v2+)

- Draft persistence (save & return) — v1.5
- Schedule send — v2
- Multiple draft variants side-by-side — v2
- Inline citations (show which thread message inspired each sentence) — v2
- Translation drafts (write in different language than thread) — v1.5
- AI-suggested attachments (link to relevant proposal) — v2
- Subject line generation — v1.5 (currently auto: "Re: ...")
- "Personalize this template" mode — v2
- Continuous refinement chat ("change the second paragraph") — v2

## Notes

- **The streaming UX is critical** — users see AI thinking, builds trust
- **Brand voice prompt is heavy:** cache aggressively
- **Cost target $0.02 per draft** at 100 drafts/day per Pro user = $60/mo per user — sustainable at $99/mo tier
- **Reuse Opsler:** AI streaming patterns, Anthropic SDK wrapper
- **Test with real users early** — draft quality is the core promise; bad drafts = lost trust
- **No subject line generation in v1:** defaults to "Re: [original]" — simpler, fewer failure modes
- **Sample user writing** — pull last 5-10 sent emails to give Sonnet style reference
- **Privacy:** don't include other workspaces' data in prompts; strict tenant isolation
