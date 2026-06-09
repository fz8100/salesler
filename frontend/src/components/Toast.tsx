'use client';

import { useState, useEffect, useCallback, createContext, useContext, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';

type ToastType = 'success' | 'info' | 'warning';

interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
  exiting?: boolean;
}

interface ToastContextValue {
  addToast: (message: string, type?: ToastType) => void;
}

const ToastContext = createContext<ToastContextValue>({ addToast: () => {} });

export function useToast() {
  return useContext(ToastContext);
}

const TOAST_DURATION = 5000;
const MAX_VISIBLE = 3;

let toastCounter = 0;

const typeConfig: Record<ToastType, { icon: ReactNode; bg: string; border: string }> = {
  success: {
    icon: <CheckCircle2 className="h-4 w-4 text-emerald-500" />,
    bg: 'bg-emerald-50',
    border: 'border-emerald-200',
  },
  info: {
    icon: <Info className="h-4 w-4 text-blue-500" />,
    bg: 'bg-blue-50',
    border: 'border-blue-200',
  },
  warning: {
    icon: <AlertTriangle className="h-4 w-4 text-amber-500" />,
    bg: 'bg-amber-50',
    border: 'border-amber-200',
  },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) =>
      prev.map((t) => (t.id === id ? { ...t, exiting: true } : t)),
    );
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 200);
  }, []);

  const addToast = useCallback(
    (message: string, type: ToastType = 'info') => {
      const id = `toast-${++toastCounter}`;
      setToasts((prev) => {
        const next = [...prev, { id, message, type }];
        // Keep only the most recent MAX_VISIBLE
        if (next.length > MAX_VISIBLE) {
          return next.slice(-MAX_VISIBLE);
        }
        return next;
      });

      setTimeout(() => removeToast(id), TOAST_DURATION);
    },
    [removeToast],
  );

  return (
    <ToastContext.Provider value={{ addToast }}>
      {children}
      {/* Toast container */}
      <div className="fixed right-4 top-4 z-[9999] flex flex-col gap-2" aria-live="polite">
        {toasts.map((toast) => {
          const config = typeConfig[toast.type];
          return (
            <div
              key={toast.id}
              className={cn(
                'flex items-center gap-2.5 rounded-xl border px-4 py-3 shadow-raised',
                config.bg,
                config.border,
                toast.exiting ? 'animate-slide-out-right' : 'animate-slide-in-right',
              )}
            >
              {config.icon}
              <span className="text-sm font-medium text-slate-800">{toast.message}</span>
              <button
                onClick={() => removeToast(toast.id)}
                className="ml-2 rounded p-0.5 text-slate-400 transition-colors hover:text-slate-600"
                aria-label="Dismiss"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
