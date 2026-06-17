/* eslint-disable no-restricted-syntax */
'use client';
import type { TableData } from '../types';
import Typography from '@/components/Typography';

interface TableBlockProps {
  tableData?: TableData;
}

export default function TableBlock({ tableData }: TableBlockProps) {
  const isEmpty = !tableData || !tableData.headers || tableData.headers.length === 0;

  if (isEmpty) {
    return (
      <div className="flex items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 py-10">
        <Typography variant="bodySm" className="text-slate-400">
          No data
        </Typography>
      </div>
    );
  }

  const { headers, rows, caption } = tableData;

  return (
    <div className="w-full">
      {caption && (
        <Typography variant="caption" className="mb-2 block">
          {caption}
        </Typography>
      )}
      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200">
              {headers.map((header, i) => (
                <th
                  key={i}
                  className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-slate-500"
                >
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIdx) => (
              <tr
                key={rowIdx}
                className={`border-b border-slate-100 ${
                  rowIdx % 2 === 1 ? 'bg-slate-50/50' : 'bg-white'
                }`}
              >
                {row.map((cell, cellIdx) => (
                  <td key={cellIdx} className="px-4 py-3 text-slate-700">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
