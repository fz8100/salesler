'use client';

import { ArrowRight, Trash2 } from 'lucide-react';

import Typography from '@/components/Typography';
import Button from '@/components/Button';
import type { PipelineStage } from './page';

interface PipelineBulkActionsProps {
  selectedIds: Set<string>;
  stages: PipelineStage[];
  t: (key: string) => string;
  onBulkStageChange: (stageId: string) => void;
  onBulkDelete: () => void;
  onClearSelection: () => void;
}

export default function PipelineBulkActions({
  selectedIds,
  stages,
  t,
  onBulkStageChange,
  onBulkDelete,
  onClearSelection,
}: PipelineBulkActionsProps) {
  if (selectedIds.size === 0) return null;

  return (
    <div className="mb-3 flex items-center gap-3 rounded-xl border border-primary-200 bg-primary-50 px-4 py-2">
      <Typography variant="bodySm" className="font-medium text-primary-700">
        {selectedIds.size} {t('selected')}
      </Typography>
      <div className="flex items-center gap-2">
        {stages.filter((s) => !s.isTerminal).map((s) => (
          <Button key={s.id} variant="outline" size="sm" onClick={() => onBulkStageChange(s.id)}>
            <ArrowRight className="mr-1 h-3 w-3" />{s.name}
          </Button>
        ))}
        <Button variant="outline" size="sm" onClick={onBulkDelete} className="text-red-600 border-red-200 hover:bg-red-50">
          <Trash2 className="mr-1 h-3 w-3" />{t('bulkDelete')}
        </Button>
      </div>
      <button onClick={onClearSelection} className="ml-auto text-xs text-neutral-400 hover:text-neutral-600">
        {t('clearSelection')}
      </button>
    </div>
  );
}
