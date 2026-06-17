'use client';

import { Sparkles, Pencil, Clock, Trophy, ThumbsDown, AlertTriangle, Trash2 } from 'lucide-react';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card, { CardHeader, CardTitle } from '@/components/Card';
import Badge from '@/components/Badge';
import { InlineEditText, InlineEditNumber, InlineEditSelect } from '@/components/InlineEdit';

// eslint-disable-next-line no-restricted-syntax
const FALLBACK_STAGE_COLOR = '#94a3b8';

interface Stage {
  id: string;
  name: string;
  order: number;
  color?: string;
  isTerminal?: boolean;
}

interface Deal {
  name: string;
  stage: string;
  stageName: string;
  value: number;
  status: string;
  source?: string;
  daysInStage?: number;
  userArchived?: boolean;
}

interface DealHeaderProps {
  deal: Deal;
  stages: Stage[];
  t: (key: string) => string;
  formatValue: (cents: number) => string;
  getDealHealthColor: (daysInStage?: number) => string;
  handleInlineSave: (patch: Record<string, unknown>) => Promise<void>;
  editing: boolean;
  onStartEdit: () => void;
  showSnoozePicker: boolean;
  onToggleSnoozePicker: () => void;
  onSnooze: (date: string) => Promise<void>;
  onMarkWon: () => void;
  onMarkLost: () => void;
  onShowNotDeal: () => void;
  onDeleteClick: () => void;
  confirmAction: string | null;
  onCancelDelete: () => void;
  onConfirmDelete: () => Promise<void>;
}

export default function DealHeader({
  deal,
  stages,
  t,
  formatValue,
  getDealHealthColor,
  handleInlineSave,
  editing,
  onStartEdit,
  showSnoozePicker,
  onToggleSnoozePicker,
  onSnooze,
  onMarkWon,
  onMarkLost,
  onShowNotDeal,
  onDeleteClick,
  confirmAction,
  onCancelDelete,
  onConfirmDelete,
}: DealHeaderProps) {
  const currentStage = stages.find((s) => s.id === deal.stage);

  return (
    <>
      <Card padding="none" className="rounded-xl">
        <CardHeader>
          <div className="flex items-start justify-between">
            <div>
              <div className="flex items-center gap-2">
                {/* Health indicator dot */}
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: getDealHealthColor(deal.daysInStage) }}
                  title={`${deal.daysInStage ?? 0} days in stage`}
                />
                {deal.status === 'open' && !editing ? (
                  <InlineEditText
                    value={deal.name}
                    onSave={(name) => handleInlineSave({ name })}
                    className="text-lg font-semibold text-slate-900"
                  />
                ) : (
                  <CardTitle>{deal.name}</CardTitle>
                )}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {deal.status === 'open' && !editing ? (
                  <InlineEditSelect
                    value={deal.stage}
                    options={stages.filter((s) => !s.isTerminal).map((s) => ({ value: s.id, label: s.name }))}
                    onSave={(stage) => handleInlineSave({ stage })}
                    displayValue={deal.stageName}
                    className="inline-flex items-center rounded-full px-2.5 py-1 text-sm font-medium text-white border-0"
                  />
                ) : (
                  <Badge
                    size="lg"
                    className="border-0 text-white"
                    style={{ backgroundColor: currentStage?.color ?? FALLBACK_STAGE_COLOR }}
                  >
                    {deal.stageName}
                  </Badge>
                )}
                {deal.source === 'auto_email' && (
                  <Badge variant="primary" size="md" icon={<Sparkles className="h-3 w-3" />}>
                    {t('ai.badge')}
                  </Badge>
                )}
                {deal.status === 'open' && !editing ? (
                  <InlineEditNumber
                    value={deal.value}
                    onSave={(value) => handleInlineSave({ value })}
                    formatDisplay={formatValue}
                    className="text-xl font-bold text-accent-600"
                  />
                ) : (
                  <Typography variant="h3" className="text-accent-600">
                    {formatValue(deal.value)}
                  </Typography>
                )}
                {deal.status !== 'open' && (
                  <Badge
                    variant={deal.status === 'won' ? 'success' : 'danger'}
                    size="md"
                  >
                    {deal.status.toUpperCase()}
                  </Badge>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {deal.status === 'open' && !editing && (
                <>
                  <Button variant="secondary" size="sm" onClick={onStartEdit} className="transition-all duration-200">
                    <Pencil className="h-3.5 w-3.5" />
                    {t('editButton')}
                  </Button>
                  <div className="relative">
                    <Button
                      variant="secondary"
                      size="sm"
                      className="transition-all duration-200"
                      onClick={onToggleSnoozePicker}
                    >
                      <Clock className="h-3.5 w-3.5" />
                      Snooze
                    </Button>
                    {showSnoozePicker && (
                      <div className="absolute top-full right-0 z-10 mt-1 rounded-lg border bg-white p-3 shadow-lg">
                        <input
                          type="date"
                          min={new Date().toISOString().split('T')[0]}
                          onChange={(e) => onSnooze(e.target.value)}
                          className="rounded border px-2 py-1 text-sm"
                        />
                      </div>
                    )}
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="text-green-600 transition-all duration-200"
                    onClick={onMarkWon}
                  >
                    <Trophy className="h-3.5 w-3.5" />
                    {t('markWon')}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="text-red-600 transition-all duration-200"
                    onClick={onMarkLost}
                  >
                    <ThumbsDown className="h-3.5 w-3.5" />
                    {t('markLost')}
                  </Button>
                  {deal.source === 'auto_email' && !deal.userArchived && (
                    <Button
                      variant="secondary"
                      size="sm"
                      className="text-amber-600 transition-all duration-200"
                      onClick={onShowNotDeal}
                    >
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {t('ai.notADeal')}
                    </Button>
                  )}
                </>
              )}
              <Button variant="danger" size="sm" onClick={onDeleteClick} className="transition-all duration-200">
                <Trash2 className="h-3.5 w-3.5" />
                {t('deleteButton')}
              </Button>
            </div>
          </div>
        </CardHeader>
      </Card>

      {/* L-13: Inline delete confirmation */}
      {confirmAction === 'delete' && (
        <div className="mt-3 flex items-center gap-3 rounded-xl border-2 border-red-200 bg-red-50 p-3">
          <Typography variant="bodySm" className="text-red-700">
            {t('confirmDelete')}
          </Typography>
          <div className="ml-auto flex gap-2">
            <Button variant="secondary" size="sm" onClick={onCancelDelete}>
              {t('confirmNo')}
            </Button>
            <Button variant="danger" size="sm" onClick={onConfirmDelete}>
              {t('confirmYes')}
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
