'use client';

import { Search, LayoutGrid, List, TableIcon, Download, Plus, X, Sparkles } from 'lucide-react';

import Button from '@/components/Button';
import Input from '@/components/Input';
import Badge from '@/components/Badge';
import Tabs from '@/components/Tabs';
import type { View, PipelineStage } from './page';

interface PipelineToolbarProps {
  view: View;
  search: string;
  autoEmailCount: number;
  showAutoEmailOnly: boolean;
  stageFilter: string;
  stages: PipelineStage[];
  t: (key: string) => string;
  onViewChange: (view: View) => void;
  onSearchChange: (value: string) => void;
  onToggleAutoEmail: () => void;
  onToggleStageFilter: (stageId: string) => void;
  onClearStageFilter: () => void;
  onExport: () => void;
  onNewDeal: () => void;
}

export default function PipelineToolbar({
  view,
  search,
  autoEmailCount,
  showAutoEmailOnly,
  stageFilter,
  stages,
  t,
  onViewChange,
  onSearchChange,
  onToggleAutoEmail,
  onToggleStageFilter,
  onClearStageFilter,
  onExport,
  onNewDeal,
}: PipelineToolbarProps) {
  const viewTabs = [
    { label: t('views.kanban'), value: 'kanban', icon: <LayoutGrid className="h-4 w-4" /> },
    { label: t('views.list'), value: 'list', icon: <List className="h-4 w-4" /> },
    { label: t('views.table'), value: 'table', icon: <TableIcon className="h-4 w-4" /> },
  ];

  return (
    <>
      {/* Actions */}
      <div className="mb-4 flex items-center gap-2 justify-end">
        <Button variant="outline" size="sm" onClick={onExport} iconLeft={<Download className="h-4 w-4" />}>
          {t('export')}
        </Button>
        <Button
          size="sm"
          onClick={onNewDeal}
          iconLeft={<Plus className="h-4 w-4" />}
        >
          {t('newDeal')}
        </Button>
      </div>

      {/* Toolbar */}
      <div className="mb-4 p-2 flex flex-col gap-3 bg-white sm:flex-row sm:items-center rounded-xl">
        <Tabs
          tabs={viewTabs}
          value={view}
          onChange={(v) => onViewChange(v as View)}
          variant="pills"
        />
        <div className="flex-1 sm:max-w-xs">
          <Input
            placeholder={t('searchPlaceholder')}
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
          />
        </div>
      </div>

      {/* Auto-deal review filter */}
      {autoEmailCount > 0 && (
        <div className="mb-3">
          <button
            onClick={onToggleAutoEmail}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-all duration-200 ${
              showAutoEmailOnly
                ? 'border-violet-300 bg-violet-100 text-violet-800'
                : 'border-neutral-200 bg-white text-neutral-600 hover:border-violet-300 hover:bg-violet-50'
            }`}
          >
            <Sparkles className="h-3 w-3" />
            {t('reviewFilter')}
            <Badge variant="info" size="sm">{autoEmailCount}</Badge>
            {showAutoEmailOnly && <X className="h-3 w-3" />}
          </button>
        </div>
      )}

      {/* Stage filter chips */}
      <div className="mb-3 flex flex-wrap gap-2">
        {stages.filter((s) => !s.isTerminal).map((s) => {
          const active = stageFilter.split(',').includes(s.id);
          return (
            <button
              key={s.id}
              onClick={() => onToggleStageFilter(s.id)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-all duration-200 ${
                active
                  ? 'border-transparent text-white'
                  : 'border-neutral-200 bg-white text-neutral-600 hover:border-neutral-300'
              }`}
              style={active ? { backgroundColor: s.color } : undefined}
            >
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: s.color }} />
              {s.name}
              {active && <X className="h-3 w-3" />}
            </button>
          );
        })}
        {stageFilter && (
          <button
            onClick={onClearStageFilter}
            className="text-xs text-neutral-400 hover:text-neutral-600"
          >
            {t('clearFilters')}
          </button>
        )}
      </div>
    </>
  );
}
