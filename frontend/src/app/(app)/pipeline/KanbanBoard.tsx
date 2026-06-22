/* eslint-disable no-restricted-syntax */
'use client';

import { useState } from 'react';
import {
  DndContext,
  DragOverlay,
  closestCorners,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragStartEvent,
  type DragEndEvent,
} from '@dnd-kit/core';
import { useDroppable } from '@dnd-kit/core';
import { useDraggable } from '@dnd-kit/core';
import { GripVertical, Sparkles, User } from 'lucide-react';
import Typography from '@/components/Typography';
import Badge from '@/components/Badge';
import Card, { CardContent } from '@/components/Card';
import EmptyState from '@/components/EmptyState';
import type { Deal, PipelineStage } from './page';
import { COLORS } from '@/lib/designTokens';

interface KanbanBoardProps {
  deals: Deal[];
  stages: PipelineStage[];
  onStageChange: (dealId: string, newStageId: string) => void;
  onDealClick: (dealId: string) => void;
  onTerminalDrop?: (dealId: string, terminalType: 'won' | 'lost') => void;
  formatValue: (cents: number) => string;
  emptyColumnLabel?: string;
}

export default function KanbanBoard({
  deals,
  stages,
  onStageChange,
  onDealClick,
  onTerminalDrop,
  formatValue,
  emptyColumnLabel,
}: KanbanBoardProps) {
  const [activeDeal, setActiveDeal] = useState<Deal | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
  );

  const handleDragStart = (event: DragStartEvent) => {
    const deal = deals.find((d) => d.dealId === event.active.id);
    setActiveDeal(deal ?? null);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveDeal(null);
    const { active, over } = event;
    if (!over) return;

    const dealId = active.id as string;
    const targetStageId = over.id as string;
    const deal = deals.find((d) => d.dealId === dealId);
    if (!deal || deal.stage === targetStageId) return;

    // If the target stage is terminal (won/lost), show the modal instead of
    // calling the update API directly — terminal moves require a reason.
    const targetStage = stages.find((s) => s.id === targetStageId);
    if (targetStage?.isTerminal && onTerminalDrop) {
      onTerminalDrop(dealId, targetStage.terminalType as 'won' | 'lost');
      return;
    }

    onStageChange(dealId, targetStageId);
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <div className="flex flex-1 gap-4 overflow-x-auto pb-4">
        {stages.map((stage) => {
          const stageDeals = deals.filter((d) => d.stage === stage.id);
          const totalValue = stageDeals.reduce((sum, d) => sum + d.value, 0);

          return (
            <KanbanColumn
              key={stage.id}
              stage={stage}
              deals={stageDeals}
              totalValue={totalValue}
              formatValue={formatValue}
              onDealClick={onDealClick}
              emptyColumnLabel={emptyColumnLabel}
            />
          );
        })}
      </div>

      <DragOverlay>
        {activeDeal && (
          <DealCard deal={activeDeal} formatValue={formatValue} isDragOverlay />
        )}
      </DragOverlay>
    </DndContext>
  );
}

function KanbanColumn({
  stage,
  deals,
  totalValue,
  formatValue,
  onDealClick,
  emptyColumnLabel,
}: {
  stage: PipelineStage;
  deals: Deal[];
  totalValue: number;
  formatValue: (cents: number) => string;
  onDealClick: (dealId: string) => void;
  emptyColumnLabel?: string;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.id });

  return (
    <div
      ref={setNodeRef}
      className={`flex w-72 flex-shrink-0 flex-col rounded-xl border-2 transition-all duration-200 ${
        isOver ? 'border-primary-400 bg-primary-50/50 shadow-md' : 'border-neutral-200 bg-neutral-50'
      }`}
    >
      {/* Column header */}
      <div className="flex items-center justify-between p-3">
        <div className="flex items-center gap-2">
          <div className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: stage.color }} />
          <Typography variant="h5" as="span" className="text-neutral-700">{stage.name}</Typography>
          <Badge variant="default" size="sm">
            {deals.length}
          </Badge>
        </div>
        <Typography variant="bodyXs" as="span" className="font-medium text-neutral-500">{formatValue(totalValue)}</Typography>
      </div>

      {/* Cards */}
      <div className="flex-1 space-y-2 overflow-y-auto p-2 stagger-children">
        {deals.map((deal) => (
          <DraggableDealCard
            key={deal.dealId}
            deal={deal}
            formatValue={formatValue}
            onClick={() => onDealClick(deal.dealId)}
            columnTotal={totalValue}
          />
        ))}
        {deals.length === 0 && (
          <EmptyState
            title={emptyColumnLabel ?? 'No deals here yet'}
            className="py-6"
          />
        )}
      </div>
    </div>
  );
}

function DraggableDealCard({
  deal,
  formatValue,
  onClick,
  columnTotal,
}: {
  deal: Deal;
  formatValue: (cents: number) => string;
  onClick: () => void;
  columnTotal?: number;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: deal.dealId,
  });

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      onClick={(e) => {
        // Don't navigate if dragging
        if (!isDragging) {
          e.stopPropagation();
          onClick();
        }
      }}
      className={`transition-all duration-200 ${isDragging ? 'opacity-30 scale-95' : ''}`}
    >
      <DealCard deal={deal} formatValue={formatValue} columnTotal={columnTotal} />
    </div>
  );
}

function getDealHealthColor(daysInStage: number): string {
  if (daysInStage <= 7) return COLORS.primary[500];   // primary — active
  if (daysInStage <= 21) return COLORS.chart.amber;  // amber — stalling
  return COLORS.danger.DEFAULT;                        // red — at risk
}

function DealCard({
  deal,
  formatValue,
  isDragOverlay,
  columnTotal,
}: {
  deal: Deal;
  formatValue: (cents: number) => string;
  isDragOverlay?: boolean;
  columnTotal?: number;
}) {
  const healthColor = getDealHealthColor(deal.daysInStage);
  const valuePercent = columnTotal && columnTotal > 0 ? Math.min((deal.value / columnTotal) * 100, 100) : 0;

  return (
    <Card
      variant="default"
      hover={!isDragOverlay}
      padding="none"
      className={`cursor-pointer rounded-[24px] border-2 border-neutral-200 transition-all duration-200 overflow-hidden ${
        isDragOverlay ? 'shadow-lg rotate-2' : ''
      }`}
    >
      {/* Health indicator — thin left border */}
      <div className="flex">
        <div className="w-1 shrink-0 rounded-l-xl" style={{ backgroundColor: healthColor }} />
        <CardContent className="flex-1 p-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <Typography variant="bodySm" className="font-medium text-neutral-900 truncate">{deal.name}</Typography>
              {deal.source === 'auto_email' && (
                <Badge
                  variant="info"
                  size="sm"
                  icon={<Sparkles className="h-2.5 w-2.5" />}
                  className="flex-shrink-0"
                >
                  AI
                </Badge>
              )}
            </div>
            <GripVertical className="h-4 w-4 flex-shrink-0 text-neutral-300" />
          </div>
          {deal.companyName && (
            <Typography variant="bodyXs" className="mt-0.5 text-neutral-500">{deal.companyName}</Typography>
          )}
          <div className="mt-2 flex items-center justify-between">
            <Typography variant="bodySm" as="span" className="font-semibold text-neutral-700">
              {formatValue(deal.value)}
            </Typography>
            <Badge
              variant={deal.daysInStage <= 7 ? 'success' : deal.daysInStage <= 21 ? 'warning' : 'danger'}
              size="sm"
            >
              {deal.daysInStage}d
            </Badge>
          </div>
          {deal.contactName && (
            <div className="mt-1.5 flex items-center gap-1.5">
              <div className="flex h-5 w-5 items-center justify-center rounded-full bg-primary-100">
                <User className="h-3 w-3 text-primary-700" />
              </div>
              <Typography variant="bodyXs" as="span" className="text-neutral-500">{deal.contactName}</Typography>
            </div>
          )}
          {/* Value bar — % of column total */}
          {valuePercent > 0 && (
            <div className="mt-2 h-1 w-full rounded-full bg-neutral-100">
              <div
                className="h-1 rounded-full transition-all duration-500"
                style={{ width: `${valuePercent}%`, backgroundColor: healthColor }}
              />
            </div>
          )}
        </CardContent>
      </div>
    </Card>
  );
}

