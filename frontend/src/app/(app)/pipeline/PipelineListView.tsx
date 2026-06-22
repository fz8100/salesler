'use client';

import { ChevronUp, ChevronDown } from 'lucide-react';

import Typography from '@/components/Typography';
import Badge from '@/components/Badge';
import Card from '@/components/Card';
import type { Deal, SortField, SortDir } from './page';

interface PipelineListViewProps {
  sortedDeals: Deal[];
  stages: { id: string; name: string; color: string }[];
  selectedIds: Set<string>;
  formatValue: (cents: number) => string;
  t: (key: string) => string;
  onToggleSelectAll: () => void;
  onToggleSelect: (dealId: string) => void;
  onSort: (field: SortField) => void;
  sortField: SortField;
  sortDir: SortDir;
  onDealClick: (dealId: string) => void;
  fallbackStageColor: string;
}

function SortIcon({
  field,
  sortField,
  sortDir,
}: {
  field: SortField;
  sortField: SortField;
  sortDir: SortDir;
}) {
  if (sortField !== field) return null;
  return sortDir === 'asc'
    ? <ChevronUp className="ml-1 inline h-3 w-3" />
    : <ChevronDown className="ml-1 inline h-3 w-3" />;
}

export default function PipelineListView({
  sortedDeals,
  stages,
  selectedIds,
  formatValue,
  t,
  onToggleSelectAll,
  onToggleSelect,
  onSort,
  sortField,
  sortDir,
  onDealClick,
  fallbackStageColor,
}: PipelineListViewProps) {
  return (
    <Card padding="none" className="overflow-hidden rounded-[24px]">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-neutral-100 bg-neutral-50">
              <th className="w-8 px-2 py-3">
                <input
                  type="checkbox"
                  checked={selectedIds.size === sortedDeals.length && sortedDeals.length > 0}
                  onChange={onToggleSelectAll}
                  className="rounded border-neutral-300"
                />
              </th>
              <th className="cursor-pointer px-4 py-3" onClick={() => onSort('name')}><Typography variant="label" className="text-neutral-500">{t('columns.name')}<SortIcon field="name" sortField={sortField} sortDir={sortDir} /></Typography></th>
              <th className="px-4 py-3"><Typography variant="label" className="text-neutral-500">{t('columns.company')}</Typography></th>
              <th className="cursor-pointer px-4 py-3" onClick={() => onSort('value')}><Typography variant="label" className="text-neutral-500">{t('columns.value')}<SortIcon field="value" sortField={sortField} sortDir={sortDir} /></Typography></th>
              <th className="cursor-pointer px-4 py-3" onClick={() => onSort('stageName')}><Typography variant="label" className="text-neutral-500">{t('columns.stage')}<SortIcon field="stageName" sortField={sortField} sortDir={sortDir} /></Typography></th>
              <th className="hidden cursor-pointer px-4 py-3 lg:table-cell" onClick={() => onSort('daysInStage')}><Typography variant="label" className="text-neutral-500">{t('columns.daysInStage')}<SortIcon field="daysInStage" sortField={sortField} sortDir={sortDir} /></Typography></th>
              <th className="hidden cursor-pointer px-4 py-3 xl:table-cell" onClick={() => onSort('createdAt')}><Typography variant="label" className="text-neutral-500">{t('columns.created')}<SortIcon field="createdAt" sortField={sortField} sortDir={sortDir} /></Typography></th>
            </tr>
          </thead>
          <tbody>
            {sortedDeals.map((deal) => {
              const stageObj = stages.find((s) => s.id === deal.stage);
              return (
                <tr
                  key={deal.dealId}
                  className="cursor-pointer border-b border-neutral-50 transition-all duration-200 hover:bg-neutral-50"
                  onClick={() => onDealClick(deal.dealId)}
                >
                  <td className="w-8 px-2 py-3" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={selectedIds.has(deal.dealId)}
                      onChange={() => onToggleSelect(deal.dealId)}
                      className="rounded border-neutral-300"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Typography variant="bodySm" className="font-medium">{deal.name}</Typography>
                      {deal.source === 'auto_email' && (
                        <Badge variant="primary" size="sm">{t('aiLabel')}</Badge>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3"><Typography variant="bodySm" className="text-neutral-600">{deal.companyName || '-'}</Typography></td>
                  <td className="px-4 py-3"><Typography variant="bodySm" className="font-medium">{formatValue(deal.value)}</Typography></td>
                  <td className="px-4 py-3">
                    <span
                      className="inline-block rounded-full px-2 py-0.5 text-white"
                      style={{ backgroundColor: stageObj?.color ?? fallbackStageColor }}
                    >
                      <Typography variant="bodyXs" as="span" className="font-medium text-white">{deal.stageName}</Typography>
                    </span>
                  </td>
                  <td className="hidden px-4 py-3 lg:table-cell">
                    <Typography variant="bodySm" className="text-neutral-500">{deal.daysInStage}d</Typography>
                  </td>
                  <td className="hidden px-4 py-3 xl:table-cell">
                    <Typography variant="bodySm" className="text-neutral-500">{new Date(deal.createdAt).toLocaleDateString()}</Typography>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
