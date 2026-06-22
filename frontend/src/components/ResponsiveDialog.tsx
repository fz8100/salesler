'use client';

import { useEffect, useRef, useCallback, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/cn';
import { X } from 'lucide-react';

interface ResponsiveDialogProps {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  /** Max width class e.g. max-w-lg, max-w-[80vw]. Defaults to max-w-md */
  maxWidth?: string;
  ariaLabel: string;
  /** Title shown in the fixed header */
  title?: string;
}

export default function ResponsiveDialog({
  open,
  onClose,
  children,
  maxWidth = 'max-w-md',
  ariaLabel,
  title,
}: ResponsiveDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    if (open) {
      triggerRef.current = document.activeElement as HTMLElement;
    }

    if (!open) {
      if (triggerRef.current) {
        triggerRef.current.focus();
        triggerRef.current = null;
      }
      return;
    }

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

    const timer = setTimeout(() => {
      const first = dialogRef.current?.querySelector<HTMLElement>(
        'button, [href], input, select, textarea',
      );
      first?.focus();
    }, 50);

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

  if (!open || !mounted) return null;

  const dialogContent = (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 animate-fade-in-down sm:items-center sm:p-4"
      onClick={handleBackdropClick}
      role="presentation"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        className={cn(
          'flex flex-col w-full max-h-[90vh]',
          'rounded-t-[24px] bg-white shadow-modal animate-fade-in-up',
          'sm:rounded-[24px] sm:max-h-[85vh]',
          maxWidth,
        )}
      >
        {/* Fixed header */}
        <div className="flex shrink-0 items-center justify-between border-b border-neutral-100 px-6 py-4">
          <h2 className="text-[18px] font-semibold text-neutral-900">
            {title ?? ariaLabel}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-600"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {children}
        </div>
      </div>
    </div>
  );

  return createPortal(dialogContent, document.body);
}

/**
 * Footer bar for ResponsiveDialog — renders inside the dialog's fixed footer area.
 * Wrap buttons/actions in this to pin them to the bottom.
 */
export function DialogFooter({ children }: { children: ReactNode }) {
  // This is a marker component — the actual footer rendering
  // is handled by ResponsiveDialog's structure.
  return (
    <div className="-mx-6 -mb-5 mt-4 border-t border-neutral-100 px-6 py-4">
      {children}
    </div>
  );
}
