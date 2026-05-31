'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { apiClient } from '@/lib/apiClient';
import { getUser, setSession } from '@/lib/authClient';
import type { User } from '@/lib/authClient';
import Typography from '@/components/Typography';
import { cn } from '@/lib/cn';

interface Workspace {
  workspaceId: string;
  name: string;
  role: string;
  tier: string;
}

interface SwitchResponse {
  accessToken: string;
  expiresIn: number;
}

export default function WorkspaceSwitcher() {
  const router = useRouter();
  const user = getUser();
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [open, setOpen] = useState(false);
  const [switching, setSwitching] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const loadWorkspaces = useCallback(async () => {
    try {
      const data = await apiClient.get<Workspace[]>('/workspaces');
      setWorkspaces(data);
    } catch {
      // Silently fail — switcher is non-critical
    }
  }, []);

  useEffect(() => {
    loadWorkspaces();
  }, [loadWorkspaces]);

  // Close on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleSwitch = async (ws: Workspace) => {
    if (ws.workspaceId === user?.workspaceId || switching) return;
    setSwitching(true);
    try {
      const result = await apiClient.post<SwitchResponse>('/auth/switch-workspace', {
        workspaceId: ws.workspaceId,
      });
      if (user) {
        const updatedUser: User = {
          ...user,
          workspaceId: ws.workspaceId,
          role: ws.role as User['role'],
          tier: ws.tier as User['tier'],
        };
        setSession(result.accessToken, result.expiresIn, updatedUser);
      }
      setOpen(false);
      router.refresh();
    } catch {
      // Silently fail
    } finally {
      setSwitching(false);
    }
  };

  // Don't render if user only has one workspace
  if (workspaces.length <= 1) return null;

  const currentWs = workspaces.find((ws) => ws.workspaceId === user?.workspaceId);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50"
      >
        <span className="flex h-6 w-6 items-center justify-center rounded bg-accent-100 text-xs font-semibold text-accent-700">
          {currentWs?.name.charAt(0).toUpperCase() ?? 'W'}
        </span>
        <Typography variant="bodySm" truncate className="max-w-[120px]">
          {currentWs?.name ?? 'Workspace'}
        </Typography>
        <svg className="h-4 w-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <div className="absolute left-0 top-full z-50 mt-1 w-56 rounded-lg border border-slate-200 bg-white py-1 shadow-raised">
          {workspaces.map((ws) => {
            const isCurrent = ws.workspaceId === user?.workspaceId;
            return (
              <button
                key={ws.workspaceId}
                type="button"
                disabled={switching}
                onClick={() => handleSwitch(ws)}
                className={cn(
                  'flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors',
                  isCurrent ? 'bg-accent-50 text-accent-700' : 'hover:bg-slate-50',
                )}
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-accent-100 text-xs font-semibold text-accent-700">
                  {ws.name.charAt(0).toUpperCase()}
                </span>
                <span className="flex-1 truncate">{ws.name}</span>
                {isCurrent && (
                  <span className="text-xs text-accent-500">Current</span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
