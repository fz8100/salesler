'use client';

import React, { createContext, useContext, useState, useCallback, useMemo, useRef } from 'react';

export interface PageHeaderTab {
  id: string;
  label: string;
  icon?: React.ReactNode;
}

export interface PageHeaderConfig {
  /** Page title displayed in top header */
  title?: string;
  /** Optional subtitle / description */
  description?: string;
  /** Tabs for pages with tab navigation */
  tabs?: PageHeaderTab[];
  /** Currently active tab id */
  activeTab?: string;
  /** Callback when tab changes */
  onTabChange?: (tabId: string) => void;
  /** Show back button */
  showBackButton?: boolean;
  /** Custom back handler (defaults to router.back()) */
  onBack?: () => void;
  /** Back button label (for screen readers) */
  backLabel?: string;
}

interface PageHeaderContextType {
  config: PageHeaderConfig;
  setConfig: (config: PageHeaderConfig) => void;
  clearConfig: () => void;
}

const PageHeaderContext = createContext<PageHeaderContextType | undefined>(undefined);

export function PageHeaderProvider({ children }: { children: React.ReactNode }) {
  const [config, setConfigState] = useState<PageHeaderConfig>({});

  const setConfig = useCallback((newConfig: PageHeaderConfig) => {
    setConfigState(newConfig);
  }, []);

  const clearConfig = useCallback(() => {
    setConfigState({});
  }, []);

  const value = useMemo(
    () => ({ config, setConfig, clearConfig }),
    [config, setConfig, clearConfig],
  );

  return (
    <PageHeaderContext.Provider value={value}>
      {children}
    </PageHeaderContext.Provider>
  );
}

export function usePageHeader() {
  const context = useContext(PageHeaderContext);
  if (!context) {
    throw new Error('usePageHeader must be used within PageHeaderProvider');
  }
  return context;
}

export interface UseSetPageHeaderOptions {
  skip?: boolean;
}

/**
 * Stable serialization of tabs array for comparison.
 * Only compares id and label since icons are React elements.
 */
function serializeTabs(tabs?: PageHeaderTab[]): string {
  if (!tabs) return '';
  return tabs.map((t) => `${t.id}:${t.label}`).join('|');
}

export function useSetPageHeader(config: PageHeaderConfig, options?: UseSetPageHeaderOptions) {
  const { setConfig } = usePageHeader();
  const skip = options?.skip ?? false;

  const configRef = useRef(config);
  configRef.current = config;

  const stableOnTabChange = useCallback((tabId: string) => {
    configRef.current.onTabChange?.(tabId);
  }, []);

  const stableOnBack = useCallback(() => {
    configRef.current.onBack?.();
  }, []);

  const tabsKey = serializeTabs(config.tabs);
  const hasOnTabChange = !!config.onTabChange;
  const hasOnBack = !!config.onBack;

  React.useLayoutEffect(() => {
    if (skip) return;

    const current = configRef.current;
    setConfig({
      title: current.title,
      description: current.description,
      tabs: current.tabs,
      activeTab: current.activeTab,
      onTabChange: hasOnTabChange ? stableOnTabChange : undefined,
      showBackButton: current.showBackButton,
      onBack: hasOnBack ? stableOnBack : undefined,
      backLabel: current.backLabel,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    setConfig,
    stableOnTabChange,
    stableOnBack,
    skip,
    config.title,
    config.description,
    tabsKey,
    config.activeTab,
    config.showBackButton,
    config.backLabel,
    hasOnTabChange,
    hasOnBack,
  ]);
}
