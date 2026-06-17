/* eslint-disable no-restricted-syntax */
'use client';
import type { TimelineItem } from '../types';
import Typography from '@/components/Typography';
import { BLOCK_COLORS } from '../blockStyles';

interface TimelineBlockProps {
  items?: TimelineItem[];
  accentColor?: string;
}

export default function TimelineBlock({ items, accentColor }: TimelineBlockProps) {
  const isEmpty = !items || items.length === 0;
  const dotColor = accentColor ?? BLOCK_COLORS.timeline.dot;
  const lineColor = BLOCK_COLORS.timeline.line;

  if (isEmpty) {
    return (
      <div className="flex items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 py-10">
        <Typography variant="bodySm" className="text-slate-400">
          No data
        </Typography>
      </div>
    );
  }

  return (
    <div className="relative">
      {/* Vertical line */}
      <div
        className="absolute left-[19px] top-2 bottom-2 w-0.5"
        style={{ backgroundColor: lineColor }}
      />

      <div className="space-y-8">
        {items.map((item, i) => (
          <div key={i} className="relative flex items-start gap-4">
            {/* Date badge */}
            <div className="flex-shrink-0 flex flex-col items-center">
              <div
                className="relative z-10 flex h-10 w-10 items-center justify-center rounded-full border-2 bg-white text-xs font-medium text-slate-600"
                style={{ borderColor: dotColor }}
              >
                {item.date}
              </div>
            </div>

            {/* Content */}
            <div className="min-w-0 flex-1 pt-1">
              <Typography variant="h5" className="text-slate-800">
                {item.title}
              </Typography>
              {item.description && (
                <Typography variant="bodySm" className="mt-1 text-slate-500">
                  {item.description}
                </Typography>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
