export interface ChartDataset {
  name: string;
  values: number[];
  color?: string;
}

export interface ChartData {
  labels: string[];
  datasets: ChartDataset[];
  title?: string;
  note?: string;
}

export interface TableData {
  headers: string[];
  rows: string[][];
  caption?: string;
}

export interface MetricItem {
  label: string;
  value: string;
  trend?: 'up' | 'down' | 'neutral';
  trendValue?: string;
}

export interface TimelineItem {
  date: string;
  title: string;
  description?: string;
}

export interface ComparisonColumn {
  heading: string;
  items: string[];
}

export type BlockType =
  | 'text' | 'heading' | 'chart/bar' | 'chart/donut' | 'chart/funnel'
  | 'table' | 'metric-grid' | 'timeline' | 'callout' | 'comparison'
  | 'pricing' | 'terms';

export type CalloutVariant = 'info' | 'success' | 'warning' | 'highlight';

export type BlockLayout = 'full' | 'two-column' | 'centered';

export interface ContentBlock {
  id: string;
  type: BlockType;
  // Text content (text, heading, callout blocks)
  content?: string;
  // Chart data (chart/bar, chart/donut, chart/funnel)
  chartData?: ChartData;
  // Table data
  tableData?: TableData;
  // Metric grid data
  metrics?: MetricItem[];
  // Timeline data
  timelineItems?: TimelineItem[];
  // Callout variant
  calloutVariant?: CalloutVariant;
  // Comparison data
  comparisonColumns?: ComparisonColumn[];
  // Layout hint
  layout?: BlockLayout;
}
