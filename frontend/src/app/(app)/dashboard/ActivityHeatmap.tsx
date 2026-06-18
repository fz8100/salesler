'use client';

import { memo, useState, Fragment, type MouseEvent } from 'react';
import { useTranslations } from 'next-intl';
import Typography from '@/components/Typography';
import Card, { CardContent } from '@/components/Card';
import { Calendar } from 'lucide-react';

interface HeatmapCell {
  hour: number;
  day: number;
  count: number;
}

interface ActivityHeatmapProps {
  data: HeatmapCell[] | undefined;
  loading: boolean;
}

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const HOUR_LABELS = Array.from({ length: 24 }, (_, i) =>
  i === 0 ? '12a' : i < 12 ? `${i}a` : i === 12 ? '12p' : `${i - 12}p`,
);

function getOpacity(maxCount: number): (count: number) => string {
  if (maxCount === 0) return () => 'bg-slate-100';
  return (count: number) => {
    if (count === 0) return 'bg-slate-100';
    const ratio = count / maxCount;
    if (ratio <= 0.25) return 'bg-accent-100';
    if (ratio <= 0.5) return 'bg-accent-300';
    if (ratio <= 0.75) return 'bg-accent-500';
    return 'bg-accent-700';
  };
}

const ActivityHeatmap = memo(function ActivityHeatmap({ data, loading }: ActivityHeatmapProps) {
  const t = useTranslations('dashboard.activityHeatmap');
  const [tooltip, setTooltip] = useState<string | null>(null);
  const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 });

  if (loading) {
    return (
      <Card padding="none">
        <CardContent>
          <div className="h-4 w-20 animate-shimmer rounded" />
          <div className="mt-3 h-32 animate-shimmer rounded-lg" />
        </CardContent>
      </Card>
    );
  }

  const cells = data ?? [];
  const maxCount = Math.max(1, ...cells.map((c) => c.count));
  const intensity = getOpacity(maxCount);

  const cellMap = new Map<string, number>();
  for (const c of cells) {
    cellMap.set(`${c.day}-${c.hour}`, c.count);
  }

  const handleMouseEnter = (day: number, hour: number, count: number) => {
    setTooltip(`${DAY_LABELS[day]} ${HOUR_LABELS[hour]}: ${count} activities`);
  };
  const handleMouseMove = (e: MouseEvent) => {
    setTooltipPos({ x: e.clientX, y: e.clientY - 32 });
  };
  const handleMouseLeave = () => setTooltip(null);

  if (cells.length === 0) {
    return (
      <Card padding="none">
        <CardContent>
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-slate-400" />
            <Typography variant="overline">{t('title')}</Typography>
          </div>
          <Typography variant="bodySm" className="mt-3 text-slate-400">
            {t('empty')}
          </Typography>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card padding="none">
      <CardContent>
        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-slate-400" />
          <Typography variant="overline">{t('title')}</Typography>
        </div>
        <div className="relative mt-3 overflow-x-auto">
          {tooltip && (
            <div
              className="pointer-events-none fixed z-50 rounded-md bg-slate-800 px-2 py-1 text-xs text-white shadow-lg"
              style={{ left: tooltipPos.x, top: tooltipPos.y }}
            >
              {tooltip}
            </div>
          )}
          <div className="grid grid-cols-[auto_repeat(24,minmax(0,1fr))] gap-0.5">
            {/* Header row */}
            <div />
            {HOUR_LABELS.map((h, i) => (
              <div key={i} className="text-center text-[8px] text-slate-400">
                {i % 3 === 0 ? h : ''}
              </div>
            ))}
            {/* Day rows */}
            {DAY_LABELS.map((dayLabel, day) => (
              <Fragment key={dayLabel}>
                <div className="pr-1 text-[10px] text-slate-400">
                  {dayLabel}
                </div>
                {Array.from({ length: 24 }, (_, hour) => {
                  const count = cellMap.get(`${day}-${hour}`) ?? 0;
                  return (
                    <div
                      key={`${day}-${hour}`}
                      className={`h-3 w-full rounded-sm cursor-crosshair ${intensity(count)}`}
                      onMouseEnter={() => handleMouseEnter(day, hour, count)}
                      onMouseMove={handleMouseMove}
                      onMouseLeave={handleMouseLeave}
                    />
                  );
                })}
              </Fragment>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
});

export default ActivityHeatmap;
