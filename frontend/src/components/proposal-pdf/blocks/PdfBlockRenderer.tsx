/* eslint-disable no-restricted-syntax */
import { View } from '@react-pdf/renderer';
import PdfTextBlock from './PdfTextBlock';
import PdfHeadingBlock from './PdfHeadingBlock';
import PdfChartBlock from './PdfChartBlock';
import PdfTableBlock from './PdfTableBlock';
import PdfMetricGridBlock from './PdfMetricGridBlock';
import PdfTimelineBlock from './PdfTimelineBlock';
import PdfCalloutBlock from './PdfCalloutBlock';
import PdfComparisonBlock from './PdfComparisonBlock';

/* ------------------------------------------------------------------ */
/*  Types (mirrored from proposal-blocks/types.ts to avoid deps)       */
/* ------------------------------------------------------------------ */

interface ChartDataset {
  name: string;
  values: number[];
  color?: string;
}

interface ChartData {
  labels: string[];
  datasets: ChartDataset[];
  title?: string;
  note?: string;
}

interface TableData {
  headers: string[];
  rows: string[][];
  caption?: string;
}

interface MetricItem {
  label: string;
  value: string;
  trend?: 'up' | 'down' | 'neutral';
  trendValue?: string;
}

interface TimelineItem {
  date: string;
  title: string;
  description?: string;
}

interface ComparisonColumn {
  heading: string;
  items: string[];
}

type CalloutVariant = 'info' | 'success' | 'warning' | 'highlight';

type BlockType =
  | 'text' | 'heading' | 'chart/bar' | 'chart/donut' | 'chart/funnel'
  | 'table' | 'metric-grid' | 'timeline' | 'callout' | 'comparison'
  | 'pricing' | 'terms';

export interface ContentBlock {
  id: string;
  type: BlockType;
  content?: string;
  chartData?: ChartData;
  tableData?: TableData;
  metrics?: MetricItem[];
  timelineItems?: TimelineItem[];
  calloutVariant?: CalloutVariant;
  comparisonColumns?: ComparisonColumn[];
  layout?: 'full' | 'two-column' | 'centered';
}

/* ------------------------------------------------------------------ */
/*  Props                                                              */
/* ------------------------------------------------------------------ */

interface PdfBlockRendererProps {
  block: ContentBlock;
}

/* ------------------------------------------------------------------ */
/*  Dispatcher                                                         */
/* ------------------------------------------------------------------ */

export default function PdfBlockRenderer({ block }: PdfBlockRendererProps) {
  const inner = renderPdfBlockContent(block);

  // Two-column layout: wrap in a horizontal flex container
  if (block.layout === 'two-column') {
    return (
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1 }}>{inner}</View>
      </View>
    );
  }

  // Centered layout: wrap in a centered container with max-width
  if (block.layout === 'centered') {
    return (
      <View style={{ alignSelf: 'center', maxWidth: 400 }}>{inner}</View>
    );
  }

  return inner;
}

function renderPdfBlockContent(block: ContentBlock): React.ReactNode {
  switch (block.type) {
    case 'text':
      return <PdfTextBlock content={block.content ?? ''} />;

    case 'heading':
      return <PdfHeadingBlock content={block.content ?? ''} />;

    case 'chart/bar':
    case 'chart/donut':
    case 'chart/funnel':
      return <PdfChartBlock chartData={block.chartData!} type={block.type} />;

    case 'table':
      return <PdfTableBlock tableData={block.tableData!} />;

    case 'metric-grid':
      return <PdfMetricGridBlock metrics={block.metrics ?? []} />;

    case 'timeline':
      return <PdfTimelineBlock timelineItems={block.timelineItems ?? []} />;

    case 'callout':
      return (
        <PdfCalloutBlock
          content={block.content ?? ''}
          calloutVariant={block.calloutVariant}
        />
      );

    case 'comparison':
      return (
        <PdfComparisonBlock comparisonColumns={block.comparisonColumns ?? []} />
      );

    case 'pricing':
    case 'terms':
      // pricing handled separately in ProposalPdfDocument; terms fall back
      return <PdfTextBlock content={block.content ?? ''} />;

    default:
      return <PdfTextBlock content={block.content ?? ''} />;
  }
}
