'use client';

import { useState, useEffect, useCallback } from 'react';

/**
 * SSR-safe persisted sidebar collapse state.
 * Centralizes localStorage access so components don't reach into it directly.
 * Uses useEffect-based hydration to avoid SSR mismatch.
 */
export function useSidebarPreference(key: string, defaultValue = false) {
  const [collapsed, setCollapsed] = useState(defaultValue);

  // Hydrate from localStorage on mount (client-only)
  useEffect(() => {
    try {
      const stored = localStorage.getItem(key);
      if (stored !== null) {
        setCollapsed(stored === 'true');
      }
    } catch {
      // localStorage unavailable — keep default
    }
  }, [key]);

  const toggle = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(key, String(next));
      } catch {
        // localStorage unavailable — persist in memory only
      }
      return next;
    });
  }, [key]);

  return { collapsed, toggle } as const;
}
