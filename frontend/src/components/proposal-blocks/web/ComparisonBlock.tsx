/* eslint-disable no-restricted-syntax */
'use client';
import type { ComparisonColumn } from '../types';
import Typography from '@/components/Typography';
import { Check } from 'lucide-react';

interface ComparisonBlockProps {
  columns?: ComparisonColumn[];
}

export default function ComparisonBlock({ columns }: ComparisonBlockProps) {
  const isEmpty = !columns || columns.length === 0;

  if (isEmpty) {
    return (
      <div className="flex items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 py-10">
        <Typography variant="bodySm" className="text-slate-400">
          No data
        </Typography>
      </div>
    );
  }

  const colOne = columns[0];
  const colTwo = columns.length >= 2 ? columns[1] : null;

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {/* Column 1 */}
      <div className="rounded-2xl border border-slate-200/70 bg-white p-5 shadow-sm">
        {colOne && (
          <>
            <Typography variant="h5" className="mb-3 text-slate-800">
              {colOne.heading}
            </Typography>
            <ul className="space-y-2">
              {colOne.items.map((item, i) => (
                <li key={i} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 flex-shrink-0 text-green-500" />
                  <Typography variant="bodySm" className="text-slate-700">
                    {item}
                  </Typography>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      {/* Column 2 */}
      <div className="rounded-2xl border border-slate-200/70 bg-white p-5 shadow-sm">
        {colTwo && (
          <>
            <Typography variant="h5" className="mb-3 text-slate-800">
              {colTwo.heading}
            </Typography>
            <ul className="space-y-2">
              {colTwo.items.map((item, i) => (
                <li key={i} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 flex-shrink-0 text-green-500" />
                  <Typography variant="bodySm" className="text-slate-700">
                    {item}
                  </Typography>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
