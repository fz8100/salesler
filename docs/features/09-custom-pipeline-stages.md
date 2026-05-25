# Feature: Custom Pipeline Stages

**Category:** Pipeline / Customization
**Tier availability:** Solo, Pro, Team (Free has fixed stages)
**Status:** v1
**Build sprint:** Sprint 2
**Related screens:** Screen 18 (Workspace Settings)
**Dependencies:** Workspace Management

---

## Overview

Workspace Owners can customize their pipeline stages: rename, reorder, change colors, add/remove. Two stages are always terminal and locked: "Closed Won" and "Closed Lost". Max 10 stages total.

## Goals

- **User:** Match the way they actually sell (consulting flow vs SaaS flow vs agency flow differ)
- **Technical:** Stage changes propagate to all views without breaking existing deals

## User Stories

- As an Owner, I want to rename "Qualified" to "Discovery Call Booked" for my specific sales process
- As an Owner, I want to add a custom stage like "Demo Scheduled" between Qualified and Proposal
- As an Owner, I want to color-code stages so kanban is visually scannable
- As an Owner, I want to delete unused stages (only if empty of deals)

## Detailed Behavior

### Default Stages (Created on Workspace Creation)
1. New (gray)
2. Qualified (blue)
3. Proposal (purple)
4. Negotiation (orange)
5. Closed Won (green, terminal, locked)
6. Closed Lost (red, terminal, locked)

### Edit UI (in Settings → Workspace)
- Drag-handle on each stage for reordering
- Inline rename
- Color picker (preset palette of 8-12 colors)
- Delete button (disabled if stage has deals)
- "+ Add Stage" button (max 10)
- "Reset to defaults" button

### Constraints
- Closed Won and Closed Lost are always:
  - Last two stages
  - Cannot be deleted
  - Cannot be reordered relative to other terminal stages
  - Used for win rate calculation
- Max 10 stages total
- Each stage has unique name (case-insensitive) within workspace

### Propagation
- Rename: deals in stage display new name immediately
- Reorder: kanban columns reorder; deal data unchanged
- Color change: visual only
- Delete: blocked if deals exist in stage; else removes
- Add: appears as new empty column

## Acceptance Criteria

### Edit Operations
- [ ] Inline rename: save on blur, validate uniqueness
- [ ] Drag reorder: positions persist via PATCH
- [ ] Color picker: 8-12 preset colors; selection saves immediately
- [ ] Delete: prompts to move deals first if stage non-empty
- [ ] Add stage: appears at position before terminal stages

### Validation
- [ ] Stage name: 1-50 chars, alphanumeric + space + dash
- [ ] No duplicate names (case-insensitive)
- [ ] Cannot delete Closed Won / Closed Lost (locked)
- [ ] Max 10 stages enforced server-side
- [ ] Terminal stages always positioned last (server enforces)

### Permissions
- [ ] Only Owner can edit stages
- [ ] Members see read-only view in settings

### Tier Gating
- [ ] Free tier: stages locked, message shown "Upgrade to customize"
- [ ] Solo+ tiers: full editing

### Propagation
- [ ] Stage rename reflected in pipeline, deal detail, all views within 1s
- [ ] Reorder reflected in kanban column order
- [ ] Color change updates badges and column headers
- [ ] WebSocket pushes stage updates to all workspace members

### Defaults
- [ ] New workspace gets 6 default stages
- [ ] "Reset to defaults" warns user; resets stages but preserves deals (assigned to closest matching stage if rename happened)

## API Contracts

```
GET /api/workspace/stages
Response: [{ id, name, color, order, isTerminal, isDefault, dealCount }]

POST /api/workspace/stages
Request:  { name, color, position? }
Response: { stage }
Errors:   400 { code: 'max_stages' | 'duplicate_name' }
          403 { code: 'tier_required' }

PATCH /api/workspace/stages/[id]
Request:  { name?, color? }
Response: { stage }
Errors:   400 { code: 'duplicate_name' | 'terminal_locked' }

DELETE /api/workspace/stages/[id]
Response: { success }
Errors:   400 { code: 'has_deals', dealCount } | { code: 'terminal_locked' }

POST /api/workspace/stages/reorder
Request:  { stageIds: [orderedArray] }
Response: { stages }
Errors:   400 { code: 'terminal_position_invalid' }

POST /api/workspace/stages/reset
Response: { stages }
(Resets to default; deals reassigned to closest match)
```

## Data Model

```
PipelineStage
PK: WORKSPACE#[workspaceId]
SK: STAGE#[order_padded]  (e.g., STAGE#0001)
Attributes:
  - id (uuid)
  - workspaceId
  - name (1-50 chars)
  - color (hex string)
  - order (integer, 1-10)
  - isTerminal (bool) — true for Closed Won/Lost
  - terminalType: 'won' | 'lost' | null
  - isDefault (bool) — created from system defaults
  - createdAt, updatedAt
```

## Edge Cases

- **User tries to delete stage with 50 deals:** Show modal "Move 50 deals to another stage first" with stage picker
- **User reorders terminal stages to middle:** Server rejects, returns error
- **Two users edit stages simultaneously:** Last write wins; second user sees confirmation prompt if conflict
- **Workspace downgraded from Solo to Free:** Custom stages retained but locked from editing (don't auto-revert)
- **AI sync runs while stages being edited:** New deals use stages as they exist at moment of creation
- **Reset to defaults when custom stages have deals:** Map deals by name similarity (e.g., "Discovery" → "Qualified")

## Testing Steps

### Test 1: Add Custom Stage
1. Owner opens /settings/workspace
2. Click "+ Add Stage", name "Demo Booked", choose blue
3. Verify: stage added at position 3 (before terminal stages)
4. Open Pipeline → verify new column "Demo Booked" visible

### Test 2: Rename Stage
1. Rename "Qualified" to "Discovery Call"
2. Verify: kanban column, deal detail, all references show new name
3. Verify: existing deals in stage unaffected

### Test 3: Reorder via Drag
1. Drag "Proposal" stage above "Qualified"
2. Verify: order persists
3. Verify: kanban columns reordered

### Test 4: Delete Stage with Deals (Blocked)
1. Try to delete "Negotiation" which has 3 deals
2. Verify: error message, picker to move deals first
3. Move deals to "Proposal"
4. Delete succeeds

### Test 5: Color Change
1. Change "Negotiation" color from orange to red
2. Verify: badge color updates everywhere
3. Verify: kanban column header reflects new color

### Test 6: Terminal Stage Locked
1. Try to delete "Closed Won"
2. Verify: blocked with clear error
3. Try to rename to "Done"
4. Verify: allowed (rename works, lock is on deletion)
5. Try to reorder above other stages
6. Verify: blocked

### Test 7: Free Tier Gate
1. Workspace on Free plan
2. Open settings, view stages section
3. Verify: stages visible but edit controls disabled
4. Verify: "Upgrade to customize" message + CTA

## Performance Targets

- Stage operations: <300ms
- Pipeline view update after stage change: <1s
- WebSocket propagation: <2s

## Out of Scope (v2+)

- Per-stage automation rules (e.g., "auto-send email when entering this stage") — v2
- Stage probability/win % weighting for forecasting — v2
- Stage entry/exit criteria (gates) — v2
- Custom terminal stages (e.g., "On Hold") — v2
- Stage descriptions / coaching notes — v2
- Multiple pipelines per workspace (e.g., sales + recruiting) — v2

## Notes

- **Default stages survived testing across personas:** founder, agency, consultant. Don't change them lightly.
- **Color palette:** use accessible colors; ensure contrast for white text on color backgrounds
- **Drag library:** @dnd-kit, same as pipeline view feature
- **Migration concern:** when adding new default stages later, only add to new workspaces; existing workspaces unaffected
- **Win rate calc:** Closed Won / (Closed Won + Closed Lost), excluding stages in middle
