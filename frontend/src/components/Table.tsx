'use client';

import { memo, useState, useCallback, useMemo, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { ChevronUp, ChevronDown, ChevronsUpDown } from 'lucide-react';
import Typography from '@/components/Typography';

export interface Column<T> {
  header: string;
  accessor: keyof T | string;
  render?: (row: T) => ReactNode;
  sortable?: boolean;
  width?: string;
  className?: string;
}

interface TableProps<T> {
  columns: Column<T>[];
  data: T[];
  keyExtractor: (row: T) => string;
  loading?: boolean;
  loadingRows?: number;
  emptyState?: ReactNode;
  onSort?: (accessor: string, direction: 'asc' | 'desc') => void;
  compact?: boolean;
  className?: string;
}

function TableInner<T>({
  columns,
  data,
  keyExtractor,
  loading,
  loadingRows = 5,
  emptyState,
  onSort,
  compact = false,
  className,
}: TableProps<T>) {
  const [sortCol, setSortCol] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const handleSort = useCallback(
    (accessor: string) => {
      const newDir = sortCol === accessor && sortDir === 'asc' ? 'desc' : 'asc';
      setSortCol(accessor);
      setSortDir(newDir);
      onSort?.(accessor, newDir);
    },
    [sortCol, sortDir, onSort],
  );

  const getValue = (row: T, accessor: string): unknown => {
    return (row as Record<string, unknown>)[accessor];
  };

  // Client-side sorting when no external onSort is provided
  const sortedData = useMemo(() => {
    if (onSort || !sortCol) return data;
    return [...data].sort((a, b) => {
      const aVal = getValue(a, sortCol);
      const bVal = getValue(b, sortCol);
      if (aVal == null && bVal == null) return 0;
      if (aVal == null) return 1;
      if (bVal == null) return -1;
      let cmp: number;
      if (typeof aVal === 'number' && typeof bVal === 'number') {
        cmp = aVal - bVal;
      } else {
        cmp = String(aVal).localeCompare(String(bVal), undefined, { sensitivity: 'base' });
      }
      return sortDir === 'desc' ? -cmp : cmp;
    });
  }, [data, sortCol, sortDir, onSort]);

  return (
    <div className={cn('rounded-xl border border-slate-200 overflow-hidden', className)}>
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="sticky top-0 z-10">
            <tr className="bg-slate-50 border-b border-slate-200">
              {columns.map((col) => (
                <th
                  key={String(col.accessor)}
                  className={cn(
                    compact ? 'px-3 py-1.5 text-left text-xs' : 'px-4 py-3 text-left text-sm',
                    'font-semibold text-slate-700',
                    col.sortable && 'cursor-pointer select-none hover:text-slate-900',
                    col.className,
                  )}
                  style={col.width ? { width: col.width } : undefined}
                  onClick={col.sortable ? () => handleSort(String(col.accessor)) : undefined}
                >
                  <span className="flex items-center gap-1">
                    {col.header}
                    {col.sortable && (
                      <span className="inline-flex text-slate-400">
                        {sortCol === String(col.accessor) ? (
                          sortDir === 'asc' ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )
                        ) : (
                          <ChevronsUpDown className="h-3.5 w-3.5" />
                        )}
                      </span>
                    )}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading &&
              Array.from({ length: loadingRows }).map((_, i) => (
                <tr key={`skel-${i}`} className="border-b border-slate-100">
                  {columns.map((col) => (
                    <td key={String(col.accessor)} className={compact ? 'px-3 py-1.5' : 'px-4 py-3'}>
                      <div className="h-4 w-3/4 animate-shimmer rounded" />
                    </td>
                  ))}
                </tr>
              ))}
            {!loading && sortedData.length === 0 && (
              <tr>
                <td colSpan={columns.length} className="px-4 py-12 text-center">
                  {emptyState || (
                    <Typography variant="bodySm" className="text-slate-500">No data available</Typography>
                  )}
                </td>
              </tr>
            )}
            {!loading &&
              sortedData.map((row) => (
                <tr
                  key={keyExtractor(row)}
                  className="border-b border-slate-100 odd:bg-white even:bg-slate-50/50 hover:bg-slate-100 transition-colors"
                >
                  {columns.map((col) => (
                    <td
                      key={String(col.accessor)}
                      className={cn(
                        compact ? 'px-3 py-1.5 text-xs' : 'px-4 py-3 text-sm',
                        'text-slate-700',
                        col.className,
                      )}
                    >
                      {col.render
                        ? col.render(row)
                        : String(getValue(row, String(col.accessor)) ?? '')}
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

const Table = memo(TableInner) as typeof TableInner;

export default Table;
