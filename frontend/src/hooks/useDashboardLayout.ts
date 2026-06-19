'use client';

import { useState, useEffect, useCallback } from 'react';

const STORAGE_KEY = 'salesler_dashboard_layout';

export interface WidgetConfig {
  id: string;
  label: string;
  visible: boolean;
  order: number;
}

const DEFAULT_WIDGETS: WidgetConfig[] = [
  { id: 'greeting', label: 'dashboard.widgets.greeting', visible: true, order: 0 },
  { id: 'pipeline', label: 'dashboard.widgets.pipeline', visible: true, order: 1 },
  { id: 'brief', label: 'dashboard.widgets.brief', visible: true, order: 2 },
  { id: 'revenue', label: 'dashboard.widgets.revenue', visible: true, order: 3 },
  { id: 'heatmap', label: 'dashboard.widgets.heatmap', visible: true, order: 4 },
  { id: 'attention', label: 'dashboard.widgets.attention', visible: true, order: 5 },
  { id: 'activity', label: 'dashboard.widgets.activity', visible: true, order: 6 },
  { id: 'wins', label: 'dashboard.widgets.wins', visible: true, order: 7 },
  { id: 'winrate', label: 'dashboard.widgets.winrate', visible: true, order: 8 },
  { id: 'proposals', label: 'dashboard.widgets.proposals', visible: true, order: 9 },
  { id: 'funnel', label: 'dashboard.widgets.funnel', visible: true, order: 10 },
  { id: 'schedule', label: 'dashboard.widgets.schedule', visible: false, order: 11 },
  { id: 'reminders', label: 'dashboard.widgets.reminders', visible: false, order: 12 },
];

function loadWidgets(): WidgetConfig[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_WIDGETS.map((w) => ({ ...w }));
    const parsed: WidgetConfig[] = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return DEFAULT_WIDGETS.map((w) => ({ ...w }));
    }
    return parsed;
  } catch {
    return DEFAULT_WIDGETS.map((w) => ({ ...w }));
  }
}

function saveWidgets(widgets: WidgetConfig[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(widgets));
  } catch {
    // localStorage quota exceeded or unavailable -- silently ignore
  }
}

export function useDashboardLayout() {
  const [widgets, setWidgets] = useState<WidgetConfig[]>(loadWidgets);

  useEffect(() => {
    saveWidgets(widgets);
  }, [widgets]);

  const toggleWidget = useCallback((id: string) => {
    setWidgets((prev) =>
      prev.map((w) => (w.id === id ? { ...w, visible: !w.visible } : w)),
    );
  }, []);

  const moveUp = useCallback((id: string) => {
    setWidgets((prev) => {
      const visible = prev.filter((w) => w.visible);
      const idx = visible.findIndex((w) => w.id === id);
      if (idx <= 0) return prev;
      const swapped = [...visible];
      [swapped[idx - 1], swapped[idx]] = [swapped[idx], swapped[idx - 1]];
      swapped.forEach((w, i) => (w.order = i));
      const hidden = prev.filter((w) => !w.visible);
      const offset = swapped.length;
      hidden.forEach((w, i) => (w.order = offset + i));
      return [...swapped, ...hidden];
    });
  }, []);

  const moveDown = useCallback((id: string) => {
    setWidgets((prev) => {
      const visible = prev.filter((w) => w.visible);
      const idx = visible.findIndex((w) => w.id === id);
      if (idx === -1 || idx >= visible.length - 1) return prev;
      const swapped = [...visible];
      [swapped[idx], swapped[idx + 1]] = [swapped[idx + 1], swapped[idx]];
      swapped.forEach((w, i) => (w.order = i));
      const hidden = prev.filter((w) => !w.visible);
      const offset = swapped.length;
      hidden.forEach((w, i) => (w.order = offset + i));
      return [...swapped, ...hidden];
    });
  }, []);

  const resetToDefault = useCallback(() => {
    setWidgets(DEFAULT_WIDGETS.map((w) => ({ ...w })));
  }, []);

  return { widgets, toggleWidget, moveUp, moveDown, resetToDefault };
}
