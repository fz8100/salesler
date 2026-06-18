'use client';

import { useState, useEffect, useCallback, useSyncExternalStore } from 'react';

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

// ── Module-level shared state so all useDashboardLayout() instances sync ──
let _widgets = loadWidgets();
const _listeners = new Set<() => void>();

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
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(widgets)); } catch { /* noop */ }
}

function emit() {
  _listeners.forEach((fn) => fn());
}

function subscribe(cb: () => void) {
  _listeners.add(cb);
  return () => { _listeners.delete(cb); };
}

export function useDashboardLayout() {
  // useSyncExternalStore ensures ALL components see the same state immediately
  const widgets = useSyncExternalStore(
    subscribe,
    () => _widgets,
    () => DEFAULT_WIDGETS,
  );

  // Persist to localStorage whenever state changes
  useEffect(() => { saveWidgets(_widgets); }, [widgets]);

  const toggleWidget = useCallback((id: string) => {
    _widgets = _widgets.map((w) => (w.id === id ? { ...w, visible: !w.visible } : w));
    saveWidgets(_widgets);
    emit();
  }, []);

  const moveUp = useCallback((id: string) => {
    const visible = _widgets.filter((w) => w.visible);
    const idx = visible.findIndex((w) => w.id === id);
    if (idx <= 0) return;
    [visible[idx - 1], visible[idx]] = [visible[idx], visible[idx - 1]];
    visible.forEach((w, i) => { w.order = i; });
    const hidden = _widgets.filter((w) => !w.visible);
    hidden.forEach((w, i) => { w.order = visible.length + i; });
    _widgets = [...visible, ...hidden];
    saveWidgets(_widgets);
    emit();
  }, []);

  const moveDown = useCallback((id: string) => {
    const visible = _widgets.filter((w) => w.visible);
    const idx = visible.findIndex((w) => w.id === id);
    if (idx === -1 || idx >= visible.length - 1) return;
    [visible[idx], visible[idx + 1]] = [visible[idx + 1], visible[idx]];
    visible.forEach((w, i) => { w.order = i; });
    const hidden = _widgets.filter((w) => !w.visible);
    hidden.forEach((w, i) => { w.order = visible.length + i; });
    _widgets = [...visible, ...hidden];
    saveWidgets(_widgets);
    emit();
  }, []);

  const resetToDefault = useCallback(() => {
    _widgets = DEFAULT_WIDGETS.map((w) => ({ ...w }));
    saveWidgets(_widgets);
    emit();
  }, []);

  return { widgets, toggleWidget, moveUp, moveDown, resetToDefault };
}
