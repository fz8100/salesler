import { memo, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import Card from '@/components/Card';
import Badge from '@/components/Badge';
import { TrendingUp, TrendingDown } from 'lucide-react';

interface StatCardProps {
  title: string;
  value: string | number;
  icon?: ReactNode;
  trend?: { value: number; label: string };
  colorScheme?: 'emerald' | 'blue' | 'purple' | 'amber' | 'rose';
  loading?: boolean;
  className?: string;
}

const iconBg: Record<string, string> = {
  emerald: 'icon-bg-emerald',
  blue: 'icon-bg-blue',
  purple: 'icon-bg-purple',
  amber: 'icon-bg-amber',
  rose: 'icon-bg-rose',
};

const StatCard = memo(function StatCard({
  title,
  value,
  icon,
  trend,
  colorScheme = 'emerald',
  loading,
  className,
}: StatCardProps) {
  if (loading) {
    return (
      <Card className={cn('p-5', className)} padding="none">
        <div className="flex items-start justify-between">
          <div className="space-y-3">
            <div className="h-4 w-24 animate-shimmer rounded" />
            <div className="h-8 w-32 animate-shimmer rounded" />
            <div className="h-4 w-20 animate-shimmer rounded" />
          </div>
          <div className="h-12 w-12 animate-shimmer rounded-xl" />
        </div>
      </Card>
    );
  }

  return (
    <Card className={cn('p-5', className)} padding="none">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">{title}</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">
            {value}
          </p>
          {trend && (
            <div className="mt-2 flex items-center gap-1">
              <Badge
                variant={trend.value >= 0 ? 'success' : 'danger'}
                size="sm"
                icon={
                  trend.value >= 0 ? (
                    <TrendingUp className="h-3 w-3" />
                  ) : (
                    <TrendingDown className="h-3 w-3" />
                  )
                }
              >
                {trend.value >= 0 ? '+' : ''}
                {trend.value}%
              </Badge>
              <span className="text-xs text-slate-500">{trend.label}</span>
            </div>
          )}
        </div>
        {icon && (
          <div
            className={cn(
              'flex h-12 w-12 items-center justify-center rounded-xl',
              iconBg[colorScheme],
            )}
          >
            {icon}
          </div>
        )}
      </div>
    </Card>
  );
});

export default StatCard;
