/* eslint-disable no-restricted-syntax */
'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { GripVertical, Plus, Trash2, RotateCcw } from 'lucide-react';
import {
  useListStagesQuery,
  useCreateStageMutation,
  useUpdateStageMutation,
  useDeleteStageMutation,
  useReorderStagesMutation,
  useResetStagesMutation,
} from '@/store/api/dealsApi';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card from '@/components/Card';
import Badge from '@/components/Badge';
import { InlineEditText } from '@/components/InlineEdit';
import { COLORS } from '@/lib/designTokens';

// eslint-disable-next-line no-restricted-syntax
const STAGE_COLORS = [
  COLORS.chart.blue, '#6366f1', '#8b5cf6', COLORS.primary[500],
  '#ec4899', COLORS.danger.DEFAULT, COLORS.chart.orange, COLORS.chart.amber,
  COLORS.primary[500], '#14b8a6', '#06b6d4', COLORS.neutral[500],
];

export default function PipelineSettingsPage() {
  const t = useTranslations('settings.pipeline');
  const { data, isLoading } = useListStagesQuery();
  const [createStage] = useCreateStageMutation();
  const [updateStage] = useUpdateStageMutation();
  const [deleteStage] = useDeleteStageMutation();
  const [reorderStages] = useReorderStagesMutation();
  const [resetStages] = useResetStagesMutation();

  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  const stages = data?.stages.slice().sort((a, b) => a.order - b.order) ?? [];
  const nonTerminal = stages.filter((s) => !s.isTerminal);
  const terminal = stages.filter((s) => s.isTerminal);

  const handleAddStage = async () => {
    const name = t('newStage', { number: nonTerminal.length + 1 });
    const color = STAGE_COLORS[nonTerminal.length % STAGE_COLORS.length]!;
    await createStage({ name, color });
  };

  const handleRename = async (stageId: string, name: string) => {
    await updateStage({ stageId, name });
  };

  const handleColorChange = async (stageId: string, color: string) => {
    await updateStage({ stageId, color });
  };

  const handleDelete = async (stageId: string) => {
    await deleteStage(stageId);
  };

  const handleReset = async () => {
    await resetStages();
    setShowResetConfirm(false);
  };

  const handleDragStart = (idx: number) => {
    setDragIdx(idx);
  };

  const handleDragOver = (e: React.DragEvent, idx: number) => {
    e.preventDefault();
    if (dragIdx === null || dragIdx === idx) return;

    const reordered = [...nonTerminal];
    const [moved] = reordered.splice(dragIdx, 1);
    reordered.splice(idx, 0, moved!);
    // Will trigger reorder on drop
    setDragIdx(idx);
  };

  const handleDrop = async () => {
    if (dragIdx === null) return;
    // Reorder by current DOM order
    const stageIds = [...nonTerminal.map((s) => s.id), ...terminal.map((s) => s.id)];
    await reorderStages({ stageIds });
    setDragIdx(null);
  };

  return (
    <div className="max-w-2xl">
      <div className="mb-6">
        <Typography variant="h2">{t('title')}</Typography>
        <Typography variant="bodySm" className="mt-1 text-neutral-500">
          {t('description')}
        </Typography>
      </div>

      {isLoading && (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-14 animate-shimmer rounded-xl bg-neutral-100" />
          ))}
        </div>
      )}

      {!isLoading && (
        <>
          {/* Non-terminal stages (draggable) */}
          <Card padding="none" className="mb-4 divide-y divide-neutral-100">
            {nonTerminal.map((stage, idx) => (
              <div
                key={stage.id}
                draggable
                onDragStart={() => handleDragStart(idx)}
                onDragOver={(e) => handleDragOver(e, idx)}
                onDrop={handleDrop}
                onDragEnd={() => setDragIdx(null)}
                className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-neutral-50"
              >
                <GripVertical className="h-4 w-4 cursor-grab text-neutral-300 active:cursor-grabbing" />
                <input
                  type="color"
                  value={stage.color}
                  onChange={(e) => handleColorChange(stage.id, e.target.value)}
                  className="h-7 w-7 cursor-pointer rounded border-0 p-0"
                  title={t('stageColor')}
                  aria-label={t('stageColor')}
                />
                <div className="flex-1">
                  <InlineEditText
                    value={stage.name}
                    onSave={(v) => handleRename(stage.id, v)}
                    className="text-sm font-medium"
                  />
                </div>
                <Typography variant="bodyXs" className="text-neutral-400">
                  #{idx + 1}
                </Typography>
                <button
                  onClick={() => handleDelete(stage.id)}
                  className="rounded p-1 text-neutral-300 transition-colors hover:bg-red-50 hover:text-red-500"
                  title={t('deleteStage')}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </Card>

          {/* Terminal stages (not draggable) */}
          {terminal.length > 0 && (
            <Card padding="none" className="mb-4 divide-y divide-neutral-100">
              {terminal.map((stage) => (
                <div key={stage.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="h-4 w-4" />
                  <span
                    className="h-7 w-7 rounded"
                    style={{ backgroundColor: stage.color }}
                  />
                  <div className="flex-1">
                    <Typography variant="bodySm" className="font-medium">{stage.name}</Typography>
                  </div>
                  <Badge variant={stage.terminalType === 'won' ? 'success' : 'danger'} size="sm">
                    {stage.terminalType === 'won' ? t('won') : t('lost')}
                  </Badge>
                  <Badge variant="default" size="sm">{t('terminal')}</Badge>
                </div>
              ))}
            </Card>
          )}

          {/* Actions */}
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={handleAddStage}
              iconLeft={<Plus className="h-4 w-4" />}
            >
              {t('addStage')}
            </Button>

            {showResetConfirm ? (
              <div className="flex items-center gap-2">
                <Typography variant="bodyXs" className="text-amber-600">
                  {t('resetConfirm')}
                </Typography>
                <Button variant="outline" size="sm" onClick={handleReset} className="text-red-600 border-red-200">
                  {t('resetDefaults')}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setShowResetConfirm(false)}>
                  {t('cancelReset')}
                </Button>
              </div>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowResetConfirm(true)}
                iconLeft={<RotateCcw className="h-4 w-4" />}
              >
                {t('resetDefaults')}
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
