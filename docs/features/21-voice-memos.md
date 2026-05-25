# Feature: Voice Memos

**Category:** AI / Productivity
**Tier availability:** Pro (60 min/mo), Team (unlimited)
**Status:** v1
**Build sprint:** Sprint 4
**Related screens:** Screen 08 (Dashboard floating action), Screen 10 (Deal Detail)
**Dependencies:** Auth, Workspace, Deepgram, Sonnet 4.5

---

## Overview

Tap-to-record audio notes about a call, meeting, or deal. Deepgram transcribes in real time. Sonnet 4.5 extracts action items, deal updates, and sentiment from the transcript. The transcript and extracted insights attach to the linked deal as a timeline event. Designed for the "I just got off a sales call and need to capture context fast" workflow.

## Goals

- **Business:** Pro-tier killer differentiator. No CRM has this in the founder/SMB space.
- **User:** Turn 90 seconds of talking into structured deal updates without typing.
- **Differentiation:** Otter.ai records but doesn't link to CRM. CRMs lack voice. Bundled is unique.

## User Stories

- As a user, I want to record a voice memo immediately after a call.
- As a user, I want the transcript searchable.
- As a user, I want action items auto-extracted (e.g., "send pricing doc").
- As a user, I want the memo to attach to the relevant deal.
- As a user, I want to see my remaining monthly minutes.

## Detailed Behavior

### Recording Trigger

- Floating "record" button on dashboard + deal detail
- Tap → permission prompt (mic access) → recording starts
- Visual: pulsing red dot, live duration counter, sound wave visualization
- Pause / Resume buttons
- Stop button → ends recording

### Mobile vs Desktop

- Both supported
- Mobile: PWA mic access via getUserMedia
- Desktop: browser mic
- Quality: 48kHz mono WebM/Opus

### Real-time Transcription

- Audio streamed to Deepgram via WebSocket
- Interim transcripts shown live (faded)
- Final transcripts shown crisp
- Speaker diarization disabled (v1 is single-speaker memos)

### After Stop

1. Audio uploaded to S3 (final blob)
2. Transcript finalized
3. AI extraction (Sonnet 4.5):
   - Action items (with optional due-date hint)
   - Deal updates (stage progression, value changes, key info)
   - Sentiment (positive / neutral / concerning)
   - Suggested next step
4. UI shows: transcript + extracted summary card + "Link to deal" button
5. User reviews, edits if needed, saves

### Linking to Deal

- Auto-link: if recorded from deal detail page → auto-linked
- Manual link: pick from deal list
- Quick action: "Create new deal from this memo" → uses memo as deal context

### Storage & Playback

- Audio file kept 90 days (Pro) / 365 days (Team) then auto-deleted
- Transcript kept forever
- Playback: in-app player with scrubbing
- Download audio: yes (MP3 fallback)
- Delete: full deletion from S3 + DynamoDB

### Quota Tracking

- Tracked per workspace per month
- Visible in record UI: "32 of 60 min used this month"
- When approaching limit (90%): warning banner
- At limit: cannot record (upgrade or wait for reset)

### Languages

- Deepgram supports 30+ languages
- Auto-detect; user can override in settings
- Sonnet extraction supports any major language

### Editing Transcript

- Inline editing for typos / corrections
- Re-trigger AI extraction after edit (V1.5)

## Acceptance Criteria

### Recording
- [ ] Tap record button → mic permission request (first time)
- [ ] Recording starts within 1s of permission granted
- [ ] Live wave visualization
- [ ] Pause/resume work without losing audio
- [ ] Stop saves audio and triggers transcription pipeline
- [ ] Max recording length: 30 min (Pro) / 60 min (Team)

### Transcription
- [ ] Real-time partial transcripts visible during recording
- [ ] Final transcript ready within 5s of stop (for <5min memos)
- [ ] Accuracy >92% on clear speech
- [ ] Filler words ("um", "uh") removed (option in settings)
- [ ] Punctuation auto-inserted

### AI Extraction
- [ ] Action items extracted (with verb-noun phrasing: "Send pricing PDF")
- [ ] Deal updates extracted (stage, value, blockers)
- [ ] Sentiment scored (positive/neutral/concerning)
- [ ] Suggested next step provided
- [ ] Output in <8s after transcription complete

### Deal Linking
- [ ] If recorded from deal detail: auto-link to that deal
- [ ] If recorded from dashboard: prompt to link (with deal suggestions)
- [ ] Linked memo appears in deal timeline
- [ ] Action items added to deal's "needs attention" / task list (V1.5 explicit tasks)

### Playback
- [ ] Audio plays in-app via HTML5 audio
- [ ] Scrub bar, play/pause, speed (1x/1.5x/2x)
- [ ] Transcript scrolls in sync with playback (V1.5)
- [ ] Download MP3 button

### Quota
- [ ] Minutes counted accurately (audio duration, not transcript length)
- [ ] Indicator visible in recording UI
- [ ] Block recording when limit hit
- [ ] Resets on calendar month change (1st at 00:00 user timezone)
- [ ] Pro: 60 min/mo; Team: unlimited

### Free / Solo Tier
- [ ] Voice memos NOT available (locked with upgrade tooltip)
- [ ] Hovering record button → "Pro feature"

### Performance
- [ ] Recording start latency: <1s
- [ ] Transcript latency: P50 <5s for 5min audio
- [ ] AI extraction: <8s
- [ ] No lag during recording (smooth wave)

### Privacy
- [ ] Audio encrypted at rest (S3 + KMS)
- [ ] Audio access scoped to workspace owner/recorder
- [ ] Deepgram contract: no training on customer data (BAA-equivalent)
- [ ] User can delete memo + audio + transcript permanently
- [ ] GDPR: data deletion within 30 days of request

### Mobile
- [ ] PWA: works offline-aware (record offline, sync transcript when online)
- [ ] iOS Safari: getUserMedia works
- [ ] Android Chrome: getUserMedia works
- [ ] Background recording (V1.5 — needs service worker)

## API Contracts

```
POST /api/voice-memos/start-recording
Response: {
  uploadUrl,         // pre-signed S3 URL for audio upload
  deepgramWsUrl,     // signed WebSocket URL for streaming transcription
  memoId
}

POST /api/voice-memos/[id]/finalize
Request:  {
  audioS3Key,
  transcript,        // final full transcript
  durationSeconds,
  dealId?: string
}
Response: {
  memo: {...},
  extractedInsights: {
    actionItems: [...],
    dealUpdates: {...},
    sentiment: 'positive'|'neutral'|'concerning',
    suggestedNextStep: string
  }
}

GET /api/voice-memos
Query:    ?dealId=...&cursor=...&limit=20
Response: { memos: [...], nextCursor }

GET /api/voice-memos/[id]
Response: { memo, audioUrl (signed), transcript, insights }

PATCH /api/voice-memos/[id]
Request:  { transcript?: string, dealId?: string }
Response: { memo }

DELETE /api/voice-memos/[id]
Response: { success }

GET /api/usage/voice-memos
Response: { minutesUsed, monthlyLimit, resetAt }
```

## Data Model

```
VoiceMemo
PK: WORKSPACE#[wsId]
SK: VOICE_MEMO#[memoId]
Attributes:
  - userId (recorder)
  - dealId (nullable)
  - title (auto-generated from first 60 chars of transcript)
  - audioS3Key
  - audioDurationSeconds
  - transcript (full text)
  - language
  - extractedInsights: {
      actionItems: [{ text, dueHint?: string }],
      dealUpdates: { stage?, value?, notes },
      sentiment: 'positive'|'neutral'|'concerning',
      suggestedNextStep: string
    }
  - createdAt
  - recordedAt
  - audioDeleteAt (TTL for audio S3 cleanup)
GSI1: by dealId (deal timeline lookup)
GSI2: by createdAt (recent memos)

VoiceMemoUsage
PK: WORKSPACE#[wsId]
SK: VOICE_USAGE#[YYYY-MM]
Attributes:
  - minutesUsed
  - resetAt
```

## AI Prompts

```
System: Extract structured insights from a sales voice memo. The memo is a
founder's notes after a sales conversation. Output JSON only.

Schema:
{
  "actionItems": [
    { "text": "verb-noun phrase, present tense", "dueHint": "optional date hint or null" }
  ],
  "dealUpdates": {
    "stage": "lead|qualified|proposal|negotiation|closed_won|closed_lost|null",
    "value": "number or null",
    "blockers": "string or null",
    "notes": "brief summary"
  },
  "sentiment": "positive|neutral|concerning",
  "suggestedNextStep": "single most important next action"
}

Rules:
- Action items are things the FOUNDER will do, not things the prospect will do
- Use verb-noun phrasing ("Send pricing PDF", not "I should send pricing")
- Sentiment "concerning" for blockers, hesitation, competitor mentions
- Suggested next step should be specific and immediate

User:
Linked deal context (if any):
{deal_summary}

Memo transcript:
{transcript}

Model: claude-sonnet-4.5
Max tokens: 600
Temperature: 0.2
Prompt caching: yes (system prompt)
Estimated cost: ~$0.02 per memo (1-2 min typical)
```

## Edge Cases

- **Silent recording (no speech):** Transcript empty; skip AI; mark "No content detected".
- **Background noise (cafe, traffic):** Deepgram handles passably; accuracy may drop to 80%.
- **Multiple speakers:** v1 assumes single speaker. V1.5 add diarization.
- **Very long recording (30+ min):** Chunk transcription; final transcript stitched.
- **User stops mid-sentence:** Process whatever was captured.
- **Network drops during recording:** Buffer locally; upload on reconnect. PWA service worker.
- **Transcript has profanity:** No filtering. User content.
- **Sensitive content (PII, health):** Encrypted; user controls deletion.
- **User uses unsupported language:** Deepgram fallback to English; AI extraction may underperform.
- **Foreign language deal context but English memo:** AI handles bilingual fine.
- **Quota mid-recording (about to hit):** Allow current recording to finish, block next.

## Testing Steps

### Test 1: Record Memo (Happy Path)
1. From dashboard, click record button
2. Grant mic permission
3. Speak 30 sec: "Just talked to Acme. They want pricing for 100 seats. Send proposal by Friday. They're comparing against Notion."
4. Stop
5. Verify: transcript appears within 5s
6. Verify: action items include "Send proposal"
7. Verify: deal updates note "100 seats, comparing against Notion"
8. Verify: sentiment = neutral or concerning

### Test 2: Auto-link from Deal
1. Open deal "Acme"
2. Click record button (on deal page)
3. Record memo
4. Stop
5. Verify: memo auto-linked to Acme deal
6. Verify: appears in deal timeline

### Test 3: Manual Link to Deal
1. Record from dashboard
2. Stop
3. Memo card shows "Link to deal"
4. Search "Acme", pick
5. Verify: linked
6. Verify: in deal timeline

### Test 4: Quota Enforcement
1. Pro user, used 58 min this month
2. Try to record 5 min memo
3. Verify: warning shown ("2 min left this month")
4. Record 1 min, stop
5. Verify: usage now 59 min
6. Try another recording
7. Verify: blocked or only allowed 1 more min

### Test 5: Solo Tier Block
1. Solo user clicks record button
2. Verify: tooltip "Voice memos require Pro"
3. Verify: button disabled or shows upgrade modal

### Test 6: Playback
1. Open existing memo
2. Click play
3. Verify: audio plays
4. Test scrub, speed change

### Test 7: Mobile Recording
1. On phone, open app
2. Tap record on dashboard
3. Permission prompt
4. Record while moving (motion noise)
5. Stop
6. Verify: transcript reasonable
7. Verify: works on iOS Safari + Android Chrome

### Test 8: Network Drop
1. Start recording on WiFi
2. Toggle airplane mode mid-recording
3. Continue speaking 30s
4. Disable airplane
5. Stop
6. Verify: audio + transcript captured (PWA buffering)

### Test 9: Edit Transcript
1. Open memo, click edit on transcript
2. Fix typo
3. Save
4. Verify: transcript updated
5. V1: AI extractions NOT re-run (V1.5: button to re-extract)

### Test 10: Delete Memo
1. Click delete on memo
2. Confirm
3. Verify: memo removed
4. Verify: audio S3 object deleted within 24h
5. Verify: deal timeline event removed

### Test 11: Audio Auto-cleanup
1. Pro memo created 91 days ago
2. Background cron runs
3. Verify: audio deleted from S3
4. Verify: transcript + insights preserved
5. Playback shows "Audio expired" message

## Performance Targets

- Recording start: <1s
- Transcription end-to-end: <5s for 5-min memo
- AI extraction: <8s
- Audio upload to S3: parallel with transcription (no delay added)
- Quota check: <100ms

## Out of Scope (v2+)

- Speaker diarization (V1.5)
- Re-extraction after transcript edit (V1.5)
- Voice memo → proposal generation (V1.5)
- Background recording on mobile (V1.5)
- Calendar event auto-creation from memo ("Schedule with Acme Friday") (V2)
- Translation of foreign-language memos (V2)
- Memo templates ("Discovery call summary", "Demo notes") (V2)
- Action items → calendar events (V2)
- Action items → team assignments (Team feature, V2)
- Memo sharing (V2)
- Bulk export of memos (V2)
- Sentiment over time per deal (V2)

## Notes

- **Deepgram pricing:** ~$0.0125 per minute for streaming. 60 min Pro tier = $0.75 raw cost. Healthy margin at $99/mo.
- **Latency optimization:** start uploading audio to S3 immediately. Don't wait for stop.
- **Real-time transcripts are a wow moment:** worth the Deepgram WebSocket complexity.
- **Don't show interim text aggressively:** flickers. Update finals only every 1-2s.
- **Audio format:** WebM/Opus for browsers. Convert to MP3 for download (server-side ffmpeg).
- **PWA recording on iOS:** iOS Safari getUserMedia works as of iOS 14.5+. Test thoroughly.
- **Privacy is critical:** voice memos often contain client names, deal sizes, sensitive info. KMS encryption non-negotiable.
- **Audio cleanup TTL:** use DynamoDB TTL to trigger Lambda → delete S3 object on expiry.
- **Reuse from Opsler:** any audio recording / upload patterns. Deepgram wrapper.
- **The 60-min Pro limit:** generous enough for daily users. Cheap to support. Drives Team upgrades for power users.
