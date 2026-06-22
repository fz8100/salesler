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
  { id: 'pipeline',   label: 'dashboard.widgets.pipeline',   visible: true,  order: 0 },
  { id: 'brief',      label: 'dashboard.widgets.brief',      visible: true,  order: 1 },
  { id: 'revenue',    label: 'dashboard.widgets.revenue',    visible: true,  order: 2 },
  { id: 'attention',  label: 'dashboard.widgets.attention',  visible: true,  order: 3 },
  { id: 'heatmap',    label: 'dashboard.widgets.heatmap',    visible: true,  order: 4 },
  { id: 'funnel',     label: 'dashboard.widgets.funnel',     visible: true,  order: 5 },
  { id: 'activity',   label: 'dashboard.widgets.activity',   visible: true,  order: 6 },
  { id: 'proposals',  label: 'dashboard.widgets.proposals',  visible: true,  order: 7 },
  { id: 'winrate',    label: 'dashboard.widgets.winrate',    visible: true,  order: 8 },
  { id: 'wins',       label: 'dashboard.widgets.wins',       visible: true,  order: 9 },
  { id: 'schedule',   label: 'dashboard.widgets.schedule',   visible: false, order: 10 },
];

function loadWidgets(): WidgetConfig[] {
  const defaults = DEFAULT_WIDGETS.map((w) => ({ ...w }));
  const validIds = new Set(DEFAULT_WIDGETS.map((w) => w.id));
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed: WidgetConfig[] = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return defaults;
    // Filter out orphaned widgets, add any missing defaults
    const filtered = parsed.filter((w) => validIds.has(w.id));
    for (const d of defaults) {
      if (!filtered.find((w) => w.id === d.id)) filtered.push(d);
    }
    return filtered;
  } catch {
    return defaults;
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
      const swapped = visible.map((w, i) => {
        if (i === idx - 1) return { ...visible[idx]!, order: i };
        if (i === idx) return { ...visible[idx - 1]!, order: i };
        return { ...w, order: i };
      });
      const orderedHidden = prev.filter((w) => !w.visible).map((w, i) => ({ ...w, order: swapped.length + i }));
      return [...swapped, ...orderedHidden];
    });
  }, []);

  const moveDown = useCallback((id: string) => {
    setWidgets((prev) => {
      const visible = prev.filter((w) => w.visible);
      const idx = visible.findIndex((w) => w.id === id);
      if (idx === -1 || idx >= visible.length - 1) return prev;
      const swapped = visible.map((w, i) => {
        if (i === idx) return { ...visible[idx + 1]!, order: i };
        if (i === idx + 1) return { ...visible[idx]!, order: i };
        return { ...w, order: i };
      });
      const orderedHidden = prev.filter((w) => !w.visible).map((w, i) => ({ ...w, order: swapped.length + i }));
      return [...swapped, ...orderedHidden];
    });
  }, []);

  const resetToDefault = useCallback(() => {
    setWidgets(DEFAULT_WIDGETS.map((w) => ({ ...w })));
  }, []);

  return { widgets, toggleWidget, moveUp, moveDown, resetToDefault };
}
