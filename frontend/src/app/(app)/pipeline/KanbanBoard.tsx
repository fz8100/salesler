'use client';

import { useState } from 'react';
import {
  DndContext,
  DragOverlay,
  closestCorners,
  PointerSensor,
  useSensor,
  useSensors,
  type DragStartEvent,
  type DragEndEvent,
} from '@dnd-kit/core';
import { useDroppable } from '@dnd-kit/core';
import { useDraggable } from '@dnd-kit/core';
import Typography from '@/components/Typography';
import type { Deal, PipelineStage } from './page';

interface KanbanBoardProps {
  deals: Deal[];
  stages: PipelineStage[];
  onStageChange: (dealId: string, newStageId: string) => void;
  onDealClick: (dealId: string) => void;
  formatValue: (cents: number) => string;
}

export default function KanbanBoard({
  deals,
  stages,
  onStageChange,
  onDealClick,
  formatValue,
}: KanbanBoardProps) {
  const [activeDeal, setActiveDeal] = useState<Deal | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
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
}: {
  stage: PipelineStage;
  deals: Deal[];
  totalValue: number;
  formatValue: (cents: number) => string;
  onDealClick: (dealId: string) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.id });

  return (
    <div
      ref={setNodeRef}
      className={`flex w-72 flex-shrink-0 flex-col rounded-lg border transition-colors ${
        isOver ? 'border-accent-300 bg-accent-50/50' : 'border-slate-200 bg-slate-50'
      }`}
    >
      {/* Column header */}
      <div className="flex items-center justify-between p-3">
        <div className="flex items-center gap-2">
          <div className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: stage.color }} />
          <Typography variant="h5" as="span" className="text-slate-700">{stage.name}</Typography>
          <Typography variant="bodyXs" as="span" className="rounded-full bg-slate-200 px-1.5 py-0.5 font-medium text-slate-600">
            {deals.length}
          </Typography>
        </div>
        <Typography variant="bodyXs" as="span" className="font-medium text-slate-500">{formatValue(totalValue)}</Typography>
      </div>

      {/* Cards */}
      <div className="flex-1 space-y-2 overflow-y-auto p-2">
        {deals.map((deal) => (
          <DraggableDealCard
            key={deal.dealId}
            deal={deal}
            formatValue={formatValue}
            onClick={() => onDealClick(deal.dealId)}
          />
        ))}
        {deals.length === 0 && (
          <div className="py-8 text-center">
            <Typography variant="bodyXs" className="text-slate-400">No deals here yet</Typography>
          </div>
        )}
      </div>
    </div>
  );
}

function DraggableDealCard({
  deal,
  formatValue,
  onClick,
}: {
  deal: Deal;
  formatValue: (cents: number) => string;
  onClick: () => void;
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
      className={isDragging ? 'opacity-30' : ''}
    >
      <DealCard deal={deal} formatValue={formatValue} />
    </div>
  );
}

function DealCard({
  deal,
  formatValue,
  isDragOverlay,
}: {
  deal: Deal;
  formatValue: (cents: number) => string;
  isDragOverlay?: boolean;
}) {
  return (
    <div
      className={`cursor-pointer rounded-lg border border-slate-200 bg-white p-3 transition-shadow hover:shadow-sm ${
        isDragOverlay ? 'shadow-lg' : ''
      }`}
    >
      <Typography variant="bodySm" className="font-medium text-slate-900">{deal.name}</Typography>
      {deal.companyName && (
        <Typography variant="bodyXs" className="mt-0.5 text-slate-500">{deal.companyName}</Typography>
      )}
      <div className="mt-2 flex items-center justify-between">
        <Typography variant="bodySm" as="span" className="font-semibold text-slate-700">
          {formatValue(deal.value)}
        </Typography>
        <Typography variant="bodyXs" as="span" className="text-slate-400">{deal.daysInStage}d</Typography>
      </div>
      {deal.contactName && (
        <div className="mt-1.5 flex items-center gap-1.5">
          <div className="flex h-5 w-5 items-center justify-center rounded-full bg-accent-100 text-[8px] font-medium text-accent-700">
            {deal.contactName[0]?.toUpperCase()}
          </div>
          <Typography variant="bodyXs" as="span" className="text-slate-500">{deal.contactName}</Typography>
        </div>
      )}
    </div>
  );
}
