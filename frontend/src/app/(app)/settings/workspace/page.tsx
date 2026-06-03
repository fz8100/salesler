'use client';

import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Building2, AlertCircle, CheckCircle } from 'lucide-react';
import { useAppSelector } from '@/store/hooks';
import {
  useGetWorkspaceQuery,
  useUpdateWorkspaceMutation,
  useDeleteWorkspaceMutation,
} from '@/store/api/settingsApi';
import Typography from '@/components/Typography';
import Input from '@/components/Input';
import Button from '@/components/Button';
import Card from '@/components/Card';

export default function WorkspaceSettingsPage() {
  const t = useTranslations('settings.workspace');
  const router = useRouter();
  const user = useAppSelector((s) => s.auth.user);
  const workspaceId = user?.workspaceId ?? '';

  const isOwner = user?.role === 'owner';

  const { data: workspace, isLoading: loading } = useGetWorkspaceQuery(workspaceId, {
    skip: !workspaceId,
  });

  const [updateWorkspace, { isLoading: saving }] = useUpdateWorkspaceMutation();
  const [deleteWorkspace] = useDeleteWorkspaceMutation();

  const [name, setName] = useState('');
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteConfirmName, setDeleteConfirmName] = useState('');
  const [deleting, setDeleting] = useState(false);

  // Sync name from fetched workspace data
  useEffect(() => {
    if (workspace) {
      setName(workspace.name);
    }
  }, [workspace]);

  const handleSave = async () => {
    if (!workspaceId || !name.trim()) return;
    setError('');
    setSaved(false);
    try {
      await updateWorkspace({ workspaceId, name: name.trim() }).unwrap();
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch {
      setError(t('errors.generic'));
    }
  };

  const handleCopyId = async () => {
    if (!workspace) return;
    await navigator.clipboard.writeText(workspace.workspaceId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDeleteClick = () => {
    setShowDeleteConfirm(true);
    setDeleteConfirmName('');
  };

  const handleDeleteConfirm = async () => {
    if (!workspaceId) return;
    setDeleting(true);
    try {
      await deleteWorkspace(workspaceId).unwrap();
      router.push('/dashboard');
    } catch {
      setError(t('errors.generic'));
    } finally {
      setDeleting(false);
      setShowDeleteConfirm(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-xl space-y-6">
        <div className="h-8 w-48 animate-shimmer rounded-xl bg-slate-100" />
        <div className="h-32 animate-shimmer rounded-xl bg-slate-100" />
      </div>
    );
  }

  return (
    <div className="max-w-xl space-y-8">
      <div className="flex items-center gap-3">
        <Building2 className="h-6 w-6 text-slate-400" />
        <Typography variant="h2">{t('title')}</Typography>
      </div>

      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-xl border-2 border-red-200 bg-red-50 p-3">
          <AlertCircle className="h-4 w-4 shrink-0 text-red-500" />
          <Typography variant="bodySm" className="text-red-600">
            {error}
          </Typography>
        </div>
      )}

      {saved && (
        <div className="flex items-center gap-2 rounded-xl border-2 border-emerald-200 bg-emerald-50 p-3">
          <CheckCircle className="h-4 w-4 shrink-0 text-emerald-500" />
          <Typography variant="bodySm" className="text-emerald-600">
            {t('saveSuccess')}
          </Typography>
        </div>
      )}

      {/* Workspace Identity */}
      <Card className="space-y-4 rounded-xl p-6">
        <div className="flex gap-2">
          <div className="flex-1">
            <Input
              label={t('nameLabel')}
              id="ws-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('namePlaceholder')}
              disabled={!isOwner}
            />
          </div>
          {isOwner && (
            <div className="flex items-end">
              <Button onClick={handleSave} loading={saving} size="sm" className="active:scale-95 transition-all duration-200">
                Save
              </Button>
            </div>
          )}
        </div>

        <fieldset className="space-y-1">
          <Typography as="label" variant="label">
            {t('idLabel')}
          </Typography>
          <div className="flex items-center gap-2">
            <Typography variant="code" as="code" className="flex-1 px-3 py-2 text-slate-600">
              {workspace?.workspaceId}
            </Typography>
            <Button variant="ghost" size="sm" onClick={handleCopyId} className="active:scale-95 transition-all duration-200">
              {copied ? t('copied') : 'Copy'}
            </Button>
          </div>
        </fieldset>
      </Card>

      {/* Delete Workspace — M-36: Type workspace name to confirm */}
      {isOwner && (
        <Card className="border-2 border-red-200 rounded-xl p-6">
          <Typography variant="h5" className="mb-2 text-red-600">
            {t('deleteTitle')}
          </Typography>
          <Typography variant="bodySm" className="mb-4 text-slate-500">
            {t('deleteDescription')}
          </Typography>
          {!showDeleteConfirm ? (
            <Button variant="danger" size="sm" onClick={handleDeleteClick} className="active:scale-95 transition-all duration-200">
              {t('deleteConfirm')}
            </Button>
          ) : (
            <div className="space-y-3 rounded-xl border-2 border-red-100 bg-red-50 p-4">
              <Typography variant="bodySm" className="text-red-700">
                {t('deleteTypeConfirm', { name: workspace?.name ?? '' })}
              </Typography>
              <Input
                placeholder={workspace?.name ?? ''}
                value={deleteConfirmName}
                onChange={(e) => setDeleteConfirmName(e.target.value)}
                autoFocus
              />
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => { setShowDeleteConfirm(false); setDeleteConfirmName(''); }}
                >
                  {t('cancelDelete')}
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  disabled={deleteConfirmName !== workspace?.name}
                  loading={deleting}
                  onClick={handleDeleteConfirm}
                  className="active:scale-95 transition-all duration-200"
                >
                  {t('deleteConfirm')}
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
