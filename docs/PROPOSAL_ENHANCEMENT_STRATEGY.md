# Proposal Enhancement Strategy

**Date:** 2026-06-17
**Status:** Design proposal for review

---

## Current State: Problems

### 1. Text Overlapping (PDF)
- `wrap={false}` on section Views means long sections overflow rather than paginate
- No max-height or page-break controls in `pdfStyles.ts`
- react-pdf has no overflow: hidden on A4 pages

### 2. Simplistic Design
- All AI-generated content is ONE markdown string per section
- Only 3 visual element types: text, pricing table, signature image
- No charts, callout boxes, timelines, metric cards, rich tables
- Cover page is bare (title + divider + metadata)
- Same look-and-feel as a Notion export, not PandaDoc

### 3. No AI Control Over Layout
- AI only decides section ORDER and TEXT CONTENT
- AI has no way to say "put a bar chart here comparing our price to market" or "show a timeline here"
- The structured prompt forces flat markdown output

### 4. Web/PDF Divergence
- Web uses `dangerouslySetInnerHTML` + DOMPurify
- PDF uses custom `parseMarkdownContent()` parser
- Different rendering paths = visual inconsistencies
- Neither path handles charts, callouts, or rich elements

---

## Core Design Principles

### Principle 1: AI-Only Rendering

**Only what the AI provides gets rendered.** There are no forced, default, or "suggested" visual elements. If the AI outputs a section with `blocks: [text, chart/bar, callout]`, those 3 blocks render. If another section has only `blocks: [text]`, only text renders. The block renderer is a pure dispatcher — no placeholders, no inferred elements, no defaults.

This means:
- The AI fully controls which visual elements appear in every section
- A proposal might have 3 charts or zero charts — AI decides
- The prompt guides the AI on when charts/callouts/metrics add value, but the AI makes the final call
- No element exists "just because the template says so"

### Principle 2: PDF = Web Parity

**The PDF proposal must be visually identical to the web proposal.** Same colors, same typography, same spacing, same component styling. The PDF is not a simplified or degraded version — it is the web view rendered to paper.

Implementation requirement:
- Every block type has exactly TWO renderers: `web/` and `pdf/`
- Both renderers receive the SAME data (same `ContentBlock` shape)
- Both renderers must produce visually equivalent output
- Design tokens (colors, spacing, typography scale) are shared between both renderers
- The PDF renderer uses react-pdf primitives (`View`, `Text`, `Svg`, `Rect`, `Line`, etc.) to replicate the web appearance
- A chart that uses accent-500 on web uses accent-500 in PDF
- A callout that has a left border and background on web has the same in PDF

---

## Target State: Rich Block Model

Instead of each section having `content: string` (markdown), each section will have `blocks: ContentBlock[]` where the AI decides:

1. **What types of blocks** to include in each section
2. **What values** each block should display
3. **What order** blocks appear within a section

### ContentBlock Types

| Block Type | AI Generates | Web Rendering | PDF Rendering |
|------------|-------------|---------------|---------------|
| `text` | Markdown paragraphs | Typography + prose | PdfTextSection parser |
| `heading` | Section sub-heading | Typography variant | 14pt Helvetica-Bold |
| `chart/bar` | Labels + values array | Recharts BarChart | react-pdf Bar (inline) |
| `chart/donut` | Segments (name, value, color) | Recharts PieChart | react-pdf Pie (inline) |
| `chart/funnel` | Stage names + deal counts | Recharts funnel | react-pdf horizontal bars |
| `table` | Headers + rows (2D array) | Table component | PdfPricingSection-like |
| `metric-grid` | 2-4 KPI cards (label, value, trend) | StatCard grid | PdfMetricCards |
| `timeline` | Milestones (date, title, desc) | Timeline UI | PdfTimeline |
| `callout` | Emoji + highlighted text | Callout card | PdfCallout (bordered box) |
| `comparison` | Two-column comparison | Side-by-side | Side-by-side |
| `pricing` | Line items (existing) | PricingTable | PdfPricingSection |
| `terms` | Text content | Typography prose | PdfTextSection |

### Data Contract (Schema Evolution)

```typescript
interface ContentBlock {
  id: string;
  type: 'text' | 'heading' | 'chart/bar' | 'chart/donut' | 'chart/funnel'
     | 'table' | 'metric-grid' | 'timeline' | 'callout' | 'comparison'
     | 'pricing' | 'terms';

  // Text blocks
  content?: string;              // markdown string for text/heading/callout

  // Chart blocks
  chartData?: {
    labels: string[];
    datasets: { name: string; values: number[]; color?: string }[];
    title?: string;
    note?: string;
  };

  // Table blocks
  tableData?: {
    headers: string[];
    rows: string[][];
    caption?: string;
  };

  // Metric grid
  metrics?: {
    label: string;
    value: string;
    trend?: 'up' | 'down' | 'neutral';
    trendValue?: string;
  }[];

  // Timeline
  timelineItems?: {
    date: string;
    title: string;
    description?: string;
  }[];

  // Callout
  calloutVariant?: 'info' | 'success' | 'warning' | 'highlight';

  // Comparison
  comparisonColumns?: {
    heading: string;
    items: string[];
  }[];

  // Layout hints
  layout?: 'full' | 'two-column' | 'centered';
}
```

### AI Prompt Changes

The tool schema moves from:
```
sections: [{ id, type, title, content, order }]
```
To:
```
sections: [{
  id, type, title, blocks: [{ id, type, content/chartData/tableData/... }], order
}]
```

The AI is instructed:
- "Use chart blocks to visualize comparisons, timelines, and metrics where they add clarity"
- "Use callout blocks to highlight key differentiators, guarantees, or pricing notes"
- "Use metric-grid blocks for KPIs the client cares about"
- "Do NOT add charts just for decoration — every visual element must serve the sales narrative"
- "For bar/donut charts, provide realistic data points. For timelines, use real dates."

---

## Implementation Plan

### Phase 1: Fix Text Overlapping (Immediate — 1 sprint)

**PDF changes:**
1. Remove `wrap={false}` — let sections paginate naturally
2. Add `minPresenceAhead={20}` to prevent orphaned section titles
3. Add explicit `break` prop after cover page and before major sections
4. Set `maxLines` on long text blocks as safety net
5. Fix `parseInline` key generation (use index-in-block + content hash)

**Web changes:**
1. Add proper prose line-height and section spacing to prevent visual overlap
2. Ensure the markdown renderer handles all common markdown constructs

### Phase 2: Rich Block Model (Core — 2-3 sprints)

**Backend:**
1. Add `blocks?: ContentBlock[]` to `ProposalSection` type
2. Backward-compatible: if `blocks` is empty, fall back to `content` string
3. Update AI prompt and tool schema to support rich blocks
4. Add block validation (Zod schema)
5. Update streaming parser to handle block deltas
6. Update `aiEdit` to handle block-level edits

**Frontend — Web:**
1. Create `BlockRenderer` component with per-type sub-renderers
2. `TextBlock` — markdown → sanitized HTML (existing logic)
3. `ChartBlock` — Recharts wrapper (existing Chart.tsx patterns)
4. `TableBlock` — Table component (existing Table.tsx)
5. `MetricGridBlock` — StatCard grid
6. `TimelineBlock` — vertical timeline component
7. `CalloutBlock` — colored bordered card
8. `ComparisonBlock` — two-column layout
9. `PricingBlock` — existing PricingTable

**Frontend — PDF:**
1. Create `PdfBlockRenderer` with per-type sub-renderers
2. `PdfChartBlock` — use react-pdf primitives (View, Text, Svg, Rect, Line, Circle, Polygon)
3. `PdfTableBlock` — existing PdfPricingSection pattern, generalized
4. `PdfMetricGridBlock` — styled card grid in react-pdf
5. `PdfTimelineBlock` — dot + line + text layout
6. `PdfCalloutBlock` — bordered View with background color
7. `PdfComparisonBlock` — two-column View
8. All blocks share `wrap={true}` allowing page breaks BETWEEN blocks

### Phase 3: Premium Design (Polish — 1 sprint)

1. **Cover page redesign:**
   - Gradient accent bar instead of flat line
   - Larger contact info box with subtle background
   - Optional: geometric background pattern using react-pdf Svg

2. **Typography upgrade:**
   - Section titles with thin accent underline
   - Better heading hierarchy (18pt → 14pt → 12pt → 10pt)
   - Proper typographic scale

3. **Color system:**
   - Workspace brand color as accent (from workspace settings)
   - Consistent chart color palette
   - Subtle alternating row colors in tables

4. **PDF security/aesthetics:**
   - Page numbers in "01 / 08" format
   - "Confidential" watermark (light, rotated, repeated)
   - Proper margins and whitespace ratios

### Phase 4: AI-Driven Layout (Smart — 1 sprint)

1. AI can specify `layout: 'two-column'` on a block to create side-by-side content
2. AI can nest a `chart` block next to a `callout` block for insight + visualization
3. AI learns which block types work well together from template-specific examples
4. Add a "design review" step where AI self-critiques its own layout choices

---

## Component Architecture (Phase 2 Detail)

### Shared Block Registry

Both web and PDF renderers use the same block type definitions and data shapes. Only the render implementation differs:

```
src/components/proposal-blocks/
├── types.ts                    # ContentBlock, ChartData, TableData, etc.
├── registry.ts                 # Block type → renderer mapping
├── web/                        # Web-specific renderers
│   ├── BlockRenderer.tsx       # Dispatcher
│   ├── TextBlock.tsx
│   ├── ChartBlock.tsx
│   ├── TableBlock.tsx
│   ├── MetricGridBlock.tsx
│   ├── TimelineBlock.tsx
│   ├── CalloutBlock.tsx
│   ├── ComparisonBlock.tsx
│   └── PricingBlock.tsx
└── pdf/                        # PDF-specific renderers
    ├── PdfBlockRenderer.tsx     # Dispatcher
    ├── PdfTextBlock.tsx
    ├── PdfChartBlock.tsx
    ├── PdfTableBlock.tsx
    ├── PdfMetricGridBlock.tsx
    ├── PdfTimelineBlock.tsx
    ├── PdfCalloutBlock.tsx
    ├── PdfComparisonBlock.tsx
    └── PdfPricingBlock.tsx
```

### Rendering Flow (Web & PDF)

```
ProposalSection
  ├── title (rendered as section heading)
  └── blocks[] (ContentBlock[])
      ├── BlockRenderer dispatches by block.type
      │   ├── text → TextBlock
      │   ├── heading → HeadingBlock
      │   ├── chart/bar → ChartBlock(type='bar')
      │   ├── chart/donut → ChartBlock(type='donut')
      │   ├── chart/funnel → ChartBlock(type='funnel')
      │   ├── table → TableBlock
      │   ├── metric-grid → MetricGridBlock
      │   ├── timeline → TimelineBlock
      │   ├── callout → CalloutBlock
      │   ├── comparison → ComparisonBlock
      │   └── pricing → PricingBlock
```

### Backward Compatibility

Existing proposals with only `content: string` (no blocks) will:
1. The renderer detects missing `blocks` array
2. Auto-wraps `content` as a single `{ type: 'text', content }` block
3. Renders identically to current behavior
4. No migration needed for existing data

---

## Risk Assessment

| Risk | Mitigation |
|------|-----------|
| AI generates bad chart data | Zod validation on chartData shape; renderer handles edge cases |
| PDF rendering of charts is pixelated | Use react-pdf Svg primitives (vector, not raster) |
| Bundle size increase from Recharts | Already a dependency; chart blocks lazy-load in web view |
| react-pdf chart rendering complexity | Keep PDF charts simple (bars, donuts — no line/area charts) |
| AI prompt token increase from richer schema | Offload to system prompt cache; block schema is mostly strings |

---

## Success Metrics

1. **Zero text overlapping** reports in PDF
2. **Average 3+ visual elements** per proposal (charts, callouts, timelines)
3. **Proposal viewer time-on-page** increases (engagement with rich content)
4. **Proposal acceptance rate** improvement (better presentation → more closes)
5. **User feedback** on proposal quality vs PandaDoc
