'use client';

import { memo, useState, useRef, useCallback, useEffect, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface TooltipProps {
  content: ReactNode;
  position?: 'top' | 'bottom' | 'left' | 'right';
  children: ReactNode;
  className?: string;
}

const Tooltip = memo(function Tooltip({
  content,
  position = 'top',
  children,
  className,
}: TooltipProps) {
  const [visible, setVisible] = useState(false);
  const [adjustedPos, setAdjustedPos] = useState(position);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(null);
  const triggerRef = useRef<HTMLDivElement>(null);

  const show = useCallback(() => {
    timerRef.current = setTimeout(() => setVisible(true), 200);
  }, []);

  const hide = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setVisible(false);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!visible || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const space = {
      top: rect.top,
      bottom: window.innerHeight - rect.bottom,
      left: rect.left,
      right: window.innerWidth - rect.right,
    };
    if (position === 'top' && space.top < 50) setAdjustedPos('bottom');
    else if (position === 'bottom' && space.bottom < 50) setAdjustedPos('top');
    else if (position === 'left' && space.left < 100) setAdjustedPos('right');
    else if (position === 'right' && space.right < 100) setAdjustedPos('left');
    else setAdjustedPos(position);
  }, [visible, position]);

  const positionClasses: Record<string, string> = {
    top: 'bottom-full left-1/2 -translate-x-1/2 mb-2',
    bottom: 'top-full left-1/2 -translate-x-1/2 mt-2',
    left: 'right-full top-1/2 -translate-y-1/2 mr-2',
    right: 'left-full top-1/2 -translate-y-1/2 ml-2',
  };

  const arrowPositionClasses: Record<string, string> = {
    top: '-bottom-1 left-1/2 -translate-x-1/2',
    bottom: '-top-1 left-1/2 -translate-x-1/2',
    left: '-right-1 top-1/2 -translate-y-1/2',
    right: '-left-1 top-1/2 -translate-y-1/2',
  };

  return (
    <div
      ref={triggerRef}
      className={cn('relative inline-flex', className)}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
    >
      {children}
      {visible && (
        <div
          role="tooltip"
          className={cn(
            'absolute z-50 px-3 py-2 text-sm text-white bg-slate-900 rounded-lg shadow-lg',
            'animate-fade-in-up whitespace-nowrap pointer-events-none',
            positionClasses[adjustedPos],
          )}
        >
          {/* Arrow pointing toward the trigger */}
          <div className={cn('absolute h-2 w-2 rotate-45 bg-slate-900', arrowPositionClasses[adjustedPos])} />
          {content}
        </div>
      )}
    </div>
  );
});

export default Tooltip;
