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

/** Render the block content based on its type, ignoring layout wrapping. */
function renderBlockContent(block: ContentBlock, accentColor?: string): React.ReactNode {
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

export default function BlockRenderer({ block, accentColor }: BlockRendererProps) {
  // Handle two-column layout: wrap content in a responsive grid
  if (block.layout === 'two-column') {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {renderBlockContent(block, accentColor)}
      </div>
    );
  }

  // Handle centered layout: wrap in a narrower centered container
  if (block.layout === 'centered') {
    return (
      <div className="max-w-2xl mx-auto">
        {renderBlockContent(block, accentColor)}
      </div>
    );
  }

  return renderBlockContent(block, accentColor);
}
