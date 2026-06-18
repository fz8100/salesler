# Free Tier Manual Template-Based Proposal Creation

**Date:** 2026-06-18
**Status:** Implementation plan — ready for development

---

## Current Gap

Free tier users cannot create proposals. The only creation path is AI generation (`POST /proposals/generate`), gated at two levels:
1. `requireTier('solo')` Express middleware
2. `quotaService.checkAndIncrementProposalQuota()` feature gate

The pricing guide (`docs/pricing-implementation-guide.md`) explicitly lists "Manual proposals (template-based)" as a Free-tier feature, but this was never built.

---

## What Already Works (No Changes Needed)

| Capability | Tier | Status |
|-----------|------|--------|
| Template CRUD (list/create/delete) | All tiers | Working |
| Proposal editing (sections, metadata) | All tiers | Working |
| Send proposal / get share link | All tiers | Working |
| Public proposal view + e-signature | Public (no auth) | Working |
| AI proposal generation | Solo+ | Working |
| AI section editing | Solo+ | Working |
| AI title suggestions | Solo+ | Working |

---

## What Needs to Change

### 1. Backend: New Endpoint — `POST /proposals/create-from-template`

**Route** (`proposal.routes.ts`):
```typescript
proposalRouter.post('/create-from-template', proposalController.createFromTemplate);
```
No `requireTier` middleware — accessible to all tiers.

**Controller** (`proposal.controller.ts`):
```typescript
async createFromTemplate(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const input = createFromTemplateSchema.parse(req.body);
    const result = await proposalService.createFromTemplate(req.auth, input);
    ok(res, result);
  } catch (err) {
    next(err);
  }
}
```

**Schema** (`proposal.schemas.ts`):
```typescript
export const createFromTemplateSchema = z.object({
  templateId: z.string().min(1),
  title: z.string().min(1).max(200),
  contactName: z.string().max(200).optional(),
  contactEmail: z.string().email().optional(),
  contactId: z.string().optional(),
  dealId: z.string().optional(),
  dealName: z.string().max(200).optional(),
  pricing: pricingSchema,
});
```

**Service** — new function in `proposal.service.crud.ts`:
```typescript
async createFromTemplate(ctx: AuthCtx, input: CreateFromTemplateInput): Promise<ProposalRecord> {
  // 1. Fetch template by ID, verify ownership (same workspace)
  const template = await proposalTemplateRepository.getById(ctx.workspaceId, input.templateId);
  if (!template) throw new NotFoundError('Template not found');

  // 2. Generate proposal ID
  const proposalId = `prop_${ulid()}`;
  const now = new Date().toISOString();

  // 3. Clone sections from template, assigning new IDs
  const sections: ProposalSection[] = template.sections.map((s, i) => ({
    id: `sec_${ulid()}`,
    type: s.type,
    title: s.title,
    content: s.content,   // template skeleton content (section headers, placeholders)
    blocks: s.blocks,     // pass through any blocks from template
    order: i,
  }));

  // 4. Build _search field
  const searchParts = [input.title, input.contactName, input.dealName]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  // 5. Create ProposalRecord (NO quota check, NO AI)
  const proposal: ProposalRecord = {
    proposalId,
    workspaceId: ctx.workspaceId,
    title: input.title,
    template: template.baseTemplate,
    status: 'draft',          // ready-to-edit, NOT 'generating'
    tone: template.tone,
    brief: undefined,         // no AI brief
    contactId: input.contactId,
    contactName: input.contactName,
    contactEmail: input.contactEmail,
    dealId: input.dealId,
    dealName: input.dealName,
    sections,
    pricing: input.pricing,
    viewCount: 0,
    _search: searchParts,
    createdAt: now,
    updatedAt: now,
    source: 'manual',         // distinguish from AI-generated
  };

  // 6. Save to DynamoDB
  await proposalRepository.create(proposal);

  // 7. Bump template usage count
  await proposalTemplateRepository.incrementUsageCount(
    ctx.workspaceId, input.templateId
  ).catch(() => {}); // fire-and-forget

  // 8. Audit log
  auditLog(ctx, {
    eventType: 'proposal.created_manual',
    metadata: { proposalId, templateId: input.templateId },
  }).catch(() => {});

  return proposal;
}
```

**Type changes needed:**
- Add `'manual'` to the `ProposalRecord` source type if not already present
- Add `source?: 'ai' | 'manual'` to `ProposalRecord` (it uses 'ai' today in createAndGenerate)

### 2. Backend: Fix Duplicate for Free Users

**Problem:** `POST /proposals/:id/duplicate` has no route middleware gate, but the underlying function calls `quotaService.checkAndIncrementProposalQuota()` which blocks free users.

**Fix:** The duplicate function should skip the quota check. Duplicating a proposal is not AI generation — it's a manual copy. Remove `quotaService.checkAndIncrementProposalQuota()` from `duplicateProposal()` in `proposal.service.crud.ts`.

### 3. Frontend: Manual Creation Flow for Free Users

**Modify `proposals/page.tsx`:**
- Check user tier from Redux auth state
- For free tier: "New Proposal" button shows a template picker modal instead of navigating to `/proposals/new`
- Template picker shows existing templates with preview of sections/pricing
- After selecting template → asks for title + pricing → calls `POST /proposals/create-from-template` → redirects to editor

**Modify `proposals/new/page.tsx`:**
- Check user tier from Redux auth state
- For free tier: redirect to `/proposals` (they shouldn't reach this page if we gate at the list level)
- Optional: could show an UpgradeModal instead

**New API hook** (`proposalsApi.ts`):
```typescript
createFromTemplate: builder.mutation<Proposal, CreateFromTemplateInput>({
  query: (body) => ({
    url: '/proposals/create-from-template',
    method: 'POST',
    body,
  }),
  invalidatesTags: ['Proposals'],
}),
```

### 4. Frontend: Template Picker Component (New)

**Location:** `src/app/(app)/proposals/TemplatePicker.tsx`

A responsive modal/bottom-sheet that:
1. Loads templates via existing `useListTemplatesQuery`
2. Shows template cards with name, description, section count, base template type
3. Shows empty state if no templates exist (with link to create from existing proposal, or note that Solo+ users can save templates)
4. After selecting template → a simple form: title input + pricing configuration → "Create Draft" button
5. On success → router.push to editor
6. "Skip templates" option: create a blank proposal with just a title and empty sections (fallback for users with no templates)

---

## Summary of Changes

| Layer | File | Change |
|-------|------|--------|
| Backend | `proposal.routes.ts` | Add `POST /create-from-template` route (no tier gate) |
| Backend | `proposal.schemas.ts` | Add `createFromTemplateSchema` Zod schema |
| Backend | `proposal.controller.ts` | Add `createFromTemplate` handler |
| Backend | `proposal.service.crud.ts` | Add `createFromTemplate` function + fix `duplicateProposal` |
| Backend | `proposal.types.ts` | Add `'manual'` source type |
| Frontend | `proposals/page.tsx` | Tier-aware New Proposal button with template picker |
| Frontend | `proposals/TemplatePicker.tsx` | New component — template list + create form |
| Frontend | `proposalsApi.ts` | Add `createFromTemplate` mutation |
| Frontend | `proposals/new/page.tsx` | Tier guard redirect |

## What Does NOT Change

- AI generation flow for Solo+ users — unchanged
- Template CRUD endpoints — unchanged
- Proposal editing, sending, viewing — unchanged
- Public proposal view — unchanged
- E-signature — unchanged
- Quota tracking for AI proposals — unchanged
