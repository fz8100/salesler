'use client';

import { useState, useEffect, useRef } from 'react';
import { useListWorkspacesQuery, useSwitchWorkspaceMutation } from '@/store/api/workspacesApi';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { setCredentials } from '@/store/slices/authSlice';
import type { User } from '@/lib/authClient';
import Typography from '@/components/Typography';
import { cn } from '@/lib/cn';
import { ChevronDown } from 'lucide-react';

export default function WorkspaceSwitcher() {
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);
  const [open, setOpen] = useState(false);
  const [switching, setSwitching] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const { data: workspaces = [] } = useListWorkspacesQuery();
  const [switchWorkspace] = useSwitchWorkspaceMutation();

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleSwitch = async (ws: typeof workspaces[number]) => {
    if (ws.workspaceId === user?.workspaceId || switching) return;
    setSwitching(true);
    try {
      const result = await switchWorkspace({ workspaceId: ws.workspaceId }).unwrap();
      if (user) {
        const updatedUser: User = {
          ...user,
          workspaceId: ws.workspaceId,
          role: ws.role as User['role'],
          tier: ws.tier as User['tier'],
        };
        dispatch(
          setCredentials({
            accessToken: result.accessToken,
            expiresIn: result.expiresIn,
            user: updatedUser,
          }),
        );
      }
      setOpen(false);
      window.location.reload();
    } catch {
      // Silently fail
    } finally {
      setSwitching(false);
    }
  };

  if (workspaces.length <= 1) return null;

  const currentWs = workspaces.find((ws) => ws.workspaceId === user?.workspaceId);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50 transition-colors duration-200"
      >
        <span className="flex h-6 w-6 items-center justify-center rounded bg-accent-100 text-xs font-semibold text-accent-700">
          {currentWs?.name.charAt(0).toUpperCase() ?? 'W'}
        </span>
        <Typography variant="bodySm" truncate className="max-w-[120px]">
          {currentWs?.name ?? 'Workspace'}
        </Typography>
        <ChevronDown className="h-4 w-4 text-slate-400" />
      </button>

      {open && (
        <div className="absolute left-0 top-full z-50 mt-1 w-56 rounded-xl border-2 border-slate-200 bg-white py-1 shadow-lg animate-scale-in">
          {workspaces.map((ws) => {
            const isCurrent = ws.workspaceId === user?.workspaceId;
            return (
              <button
                key={ws.workspaceId}
                type="button"
                disabled={switching}
                onClick={() => handleSwitch(ws)}
                className={cn(
                  'flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors duration-200',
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
