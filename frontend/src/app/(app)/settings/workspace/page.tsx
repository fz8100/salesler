'use client';

import { useState, useEffect, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { apiClient } from '@/lib/apiClient';
import { getUser } from '@/lib/authClient';
import Typography from '@/components/Typography';
import Input from '@/components/Input';
import Button from '@/components/Button';
import Card from '@/components/Card';

interface WorkspaceData {
  workspaceId: string;
  name: string;
  ownerId: string;
  tier: string;
}

export default function WorkspaceSettingsPage() {
  const t = useTranslations('settings.workspace');
  const user = getUser();

  const [workspace, setWorkspace] = useState<WorkspaceData | null>(null);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(true);

  const isOwner = user?.role === 'owner';

  const loadWorkspace = useCallback(async () => {
    if (!user?.workspaceId) return;
    try {
      const data = await apiClient.get<WorkspaceData>(
        `/workspaces/${user.workspaceId}`,
      );
      setWorkspace(data);
      setName(data.name);
    } catch {
      setError(t('errors.generic'));
    } finally {
      setLoading(false);
    }
  }, [user?.workspaceId, t]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const handleSave = async () => {
    if (!user?.workspaceId || !name.trim()) return;
    setSaving(true);
    setError('');
    setSaved(false);
    try {
      await apiClient.patch(`/workspaces/${user.workspaceId}`, {
        name: name.trim(),
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch {
      setError(t('errors.generic'));
    } finally {
      setSaving(false);
    }
  };

  const handleCopyId = async () => {
    if (!workspace) return;
    await navigator.clipboard.writeText(workspace.workspaceId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDelete = async () => {
    if (!user?.workspaceId) return;
    if (!window.confirm(t('deleteDescription'))) return;
    try {
      await apiClient.delete(`/workspaces/${user.workspaceId}`);
      window.location.href = '/dashboard';
    } catch {
      setError(t('errors.generic'));
    }
  };

  if (loading) {
    return (
      <div className="max-w-xl space-y-6">
        <div className="h-8 w-48 animate-pulse rounded bg-slate-100" />
        <div className="h-32 animate-pulse rounded-xl bg-slate-100" />
      </div>
    );
  }

  return (
    <div className="max-w-xl space-y-8">
      <Typography variant="h2">{t('title')}</Typography>

      {error && (
        <div role="alert" className="rounded border border-red-200 bg-red-50 p-3">
          <Typography variant="bodySm" className="text-red-600">
            {error}
          </Typography>
        </div>
      )}

      {/* Workspace Identity */}
      <Card className="space-y-4 p-6">
        <fieldset className="space-y-1">
          <Typography as="label" variant="label" htmlFor="ws-name">
            {t('nameLabel')}
          </Typography>
          <div className="flex gap-2">
            <Input
              id="ws-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('namePlaceholder')}
              disabled={!isOwner}
              className="flex-1"
            />
            {isOwner && (
              <Button onClick={handleSave} loading={saving} size="sm">
                {saved ? t('saveSuccess') : t('title') && 'Save'}
              </Button>
            )}
          </div>
        </fieldset>

        <fieldset className="space-y-1">
          <Typography as="label" variant="label">
            {t('idLabel')}
          </Typography>
          <div className="flex items-center gap-2">
            <Typography variant="code" as="code" className="flex-1 px-3 py-2 text-slate-600">
              {workspace?.workspaceId}
            </Typography>
            <Button variant="ghost" size="sm" onClick={handleCopyId}>
              {copied ? t('copied') : 'Copy'}
            </Button>
          </div>
        </fieldset>
      </Card>

      {/* Delete Workspace */}
      {isOwner && (
        <Card className="border-red-200 p-6">
          <Typography variant="h5" className="mb-2 text-red-600">
            {t('deleteTitle')}
          </Typography>
          <Typography variant="bodySm" className="mb-4 text-slate-500">
            {t('deleteDescription')}
          </Typography>
          <Button variant="danger" size="sm" onClick={handleDelete}>
            {t('deleteConfirm')}
          </Button>
        </Card>
      )}
    </div>
  );
}
