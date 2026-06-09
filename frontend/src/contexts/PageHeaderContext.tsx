'use client';

import React, { createContext, useContext, useState, useCallback, useMemo, useRef } from 'react';

export interface PageHeaderConfig {
  /** Page title displayed in top header */
  title?: string;
  /** Optional subtitle / description */
  description?: string;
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

export function useSetPageHeader(config: PageHeaderConfig, options?: UseSetPageHeaderOptions) {
  const { setConfig } = usePageHeader();
  const skip = options?.skip ?? false;

  const configRef = useRef(config);
  configRef.current = config;

  const stableOnBack = useCallback(() => {
    configRef.current.onBack?.();
  }, []);

  const hasOnBack = !!config.onBack;

  React.useLayoutEffect(() => {
    if (skip) return;

    setConfig({
      title: configRef.current.title,
      description: configRef.current.description,
      showBackButton: configRef.current.showBackButton,
      onBack: hasOnBack ? stableOnBack : undefined,
      backLabel: configRef.current.backLabel,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    setConfig,
    stableOnBack,
    skip,
    config.title,
    config.description,
    config.showBackButton,
    config.backLabel,
    hasOnBack,
  ]);
}
