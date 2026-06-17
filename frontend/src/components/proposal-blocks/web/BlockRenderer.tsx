/* eslint-disable no-restricted-syntax */
'use client';
import type { ContentBlock } from '../types';
import TextBlock from './TextBlock';
import HeadingBlock from './HeadingBlock';
import ChartBlock from './ChartBlock';
import TableBlock from './TableBlock';
import MetricGridBlock from './MetricGridBlock';
import TimelineBlock from './TimelineBlock';
import CalloutBlock from './CalloutBlock';
import ComparisonBlock from './ComparisonBlock';

interface BlockRendererProps {
  block: ContentBlock;
  accentColor?: string;
}

export default function BlockRenderer({ block, accentColor }: BlockRendererProps) {
  switch (block.type) {
    case 'text':
      return <TextBlock content={block.content ?? ''} />;
    case 'heading':
      return <HeadingBlock content={block.content ?? ''} />;
    case 'chart/bar':
      return <ChartBlock type="bar" chartData={block.chartData} accentColor={accentColor} />;
    case 'chart/donut':
      return <ChartBlock type="donut" chartData={block.chartData} accentColor={accentColor} />;
    case 'chart/funnel':
      return <ChartBlock type="funnel" chartData={block.chartData} accentColor={accentColor} />;
    case 'table':
      return <TableBlock tableData={block.tableData} />;
    case 'metric-grid':
      return <MetricGridBlock metrics={block.metrics} accentColor={accentColor} />;
    case 'timeline':
      return <TimelineBlock items={block.timelineItems} accentColor={accentColor} />;
    case 'callout':
      return <CalloutBlock content={block.content ?? ''} variant={block.calloutVariant ?? 'info'} />;
    case 'comparison':
      return <ComparisonBlock columns={block.comparisonColumns} />;
    default:
      return <TextBlock content={block.content ?? ''} />;
  }
}
