'use client';

import { memo } from 'react';
import Typography from '@/components/Typography';
import { Sun, Sunset, Moon } from 'lucide-react';

type TimeOfDay = 'morning' | 'afternoon' | 'evening';

interface GreetingBannerProps {
  greeting: string;
  dateStr: string;
  timeOfDay: TimeOfDay;
  summary?: string;
}

const timeIcon: Record<TimeOfDay, React.ReactNode> = {
  morning: <Sun className="h-6 w-6 text-amber-400" />,
  afternoon: <Sunset className="h-6 w-6 text-orange-400" />,
  evening: <Moon className="h-6 w-6 text-purple-400" />,
};

const GreetingBanner = memo(function GreetingBanner({
  greeting,
  dateStr,
  timeOfDay,
  summary,
}: GreetingBannerProps) {
  return (
    <div className="relative overflow-hidden rounded-[24px] bg-dark-card p-6 shadow-card sm:p-8">
      {/* Subtle decorative blobs */}
      <div className="pointer-events-none absolute -right-6 -top-6 h-32 w-32 rounded-full bg-white/[0.06]" />
      <div className="pointer-events-none absolute -bottom-4 right-16 h-20 w-20 rounded-full bg-white/[0.05]" />

      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <Typography variant="h1" className="text-white">
            {greeting}
          </Typography>
          <Typography variant="bodySm" className="mt-1 text-neutral-400">
            {dateStr}
          </Typography>
          {summary && (
            <Typography variant="bodySm" className="mt-1.5 text-neutral-300">
              {summary}
            </Typography>
          )}
        </div>

        <div className="hidden shrink-0 items-center justify-center rounded-2xl bg-white/15 p-3 sm:flex">
          {timeIcon[timeOfDay]}
        </div>
      </div>
    </div>
  );
});

export default GreetingBanner;
