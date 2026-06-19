'use client';

import { memo } from 'react';
import Typography from '@/components/Typography';
import { Sun, Sunset, Moon } from 'lucide-react';

type TimeOfDay = 'morning' | 'afternoon' | 'evening';

interface GreetingBannerProps {
  greeting: string;
  dateStr: string;
  timeOfDay: TimeOfDay;
  /** Optional summary line, e.g. "You have 12 active deals worth $45.2k" */
  summary?: string;
}

const timeConfig: Record<TimeOfDay, {
  icon: React.ReactNode;
  gradient: string;
  accent: string;
}> = {
  morning: {
    icon: <Sun className="h-8 w-8 text-amber-200" />,
    gradient: 'from-slate-900 via-teal-900 to-emerald-800',
    accent: 'bg-white/10',
  },
  afternoon: {
    icon: <Sunset className="h-8 w-8 text-orange-300" />,
    gradient: 'from-slate-900 via-emerald-900 to-teal-900',
    accent: 'bg-white/10',
  },
  evening: {
    icon: <Moon className="h-8 w-8 text-indigo-300" />,
    gradient: 'from-slate-950 via-slate-900 to-teal-950',
    accent: 'bg-white/10',
  },
};

const GreetingBanner = memo(function GreetingBanner({
  greeting,
  dateStr,
  timeOfDay,
  summary,
}: GreetingBannerProps) {
  const config = timeConfig[timeOfDay];

  return (
    <div className="relative rounded-2xl shadow-sm">
      {/* Background layer: gradient + decorative shapes clipped to rounded corners */}
      <div
        className={`absolute inset-0 overflow-hidden rounded-2xl bg-gradient-to-r ${config.gradient}`}
        aria-hidden="true"
      >
        <div className="pointer-events-none absolute -right-6 -top-6 h-32 w-32 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute -bottom-4 right-16 h-20 w-20 rounded-full bg-white/[0.07]" />
        <div className="pointer-events-none absolute right-28 top-2 h-12 w-12 rounded-full bg-white/[0.05]" />
      </div>

      {/* Content layer (not clipped — so any future dropdowns/tooltips remain visible) */}
      <div className="relative z-10 flex items-center justify-between gap-4 p-5 pr-14 sm:p-6 sm:pr-16">
        {/* Text content */}
        <div className="min-w-0 flex-1">
          <Typography as="h1" className="text-lg font-bold tracking-tight text-white sm:text-xl">
            {greeting} <span className="text-primary-200/50">·</span>{' '}
            <span className="text-base font-medium text-primary-200/70 sm:text-lg">{dateStr}</span>
          </Typography>
          {summary && (
            <Typography variant="bodySm" className="mt-2 text-white/90">
              {summary}
            </Typography>
          )}
        </div>

        {/* Time-of-day icon */}
        <div className={`hidden shrink-0 items-center justify-center rounded-2xl ${config.accent} p-4 sm:flex`}>
          <span className="text-white/90">
            {config.icon}
          </span>
        </div>
      </div>
    </div>
  );
});

export default GreetingBanner;
