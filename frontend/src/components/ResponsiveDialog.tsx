'use client';

import { useEffect, useRef, useCallback, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface ResponsiveDialogProps {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  /** Max width for desktop centered dialog (default: max-w-md) */
  maxWidth?: string;
  /** Accessible label for the dialog */
  ariaLabel: string;
}

/**
 * Responsive dialog container:
 * - Desktop (md+): centered modal with backdrop
 * - Mobile (<md): bottom sheet that slides up from bottom
 *
 * Handles focus trapping, Escape to close, and backdrop click.
 */
export default function ResponsiveDialog({
  open,
  onClose,
  children,
  maxWidth = 'max-w-md',
  ariaLabel,
}: ResponsiveDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);

  // Focus trap + Escape handler
  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== 'Tab' || !dialogRef.current) return;

      const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      );
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    // Focus the first focusable element
    const timer = setTimeout(() => {
      const first = dialogRef.current?.querySelector<HTMLElement>(
        'button, [href], input, select, textarea',
      );
      first?.focus();
    }, 50);

    // Prevent body scroll
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      clearTimeout(timer);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  const handleBackdropClick = useCallback(
    (e: React.MouseEvent) => {
      if (e.target === e.currentTarget) onClose();
    },
    [onClose],
  );

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 md:items-center md:p-4"
      onClick={handleBackdropClick}
      role="presentation"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        className={cn(
          // Mobile: bottom sheet (full width, rounded top, max 90vh)
          'w-full animate-in slide-in-from-bottom rounded-t-2xl bg-white shadow-overlay',
          'max-h-[90vh] overflow-y-auto',
          // Desktop: centered dialog (constrained width, fully rounded)
          'md:rounded-xl',
          maxWidth,
        )}
      >
        {children}
      </div>
    </div>
  );
}
