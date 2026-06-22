'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Key, Globe, Copy, Trash2 } from 'lucide-react';
import {
  useListApiKeysQuery,
  useCreateApiKeyMutation,
  useDeleteApiKeyMutation,
} from '@/store/api/settingsApi';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Input from '@/components/Input';
import Card from '@/components/Card';
import EmptyState from '@/components/EmptyState';

export default function ApiKeysPage() {
  const t = useTranslations('settings.apiKeys');

  const { data, isLoading: loading, isError, refetch } = useListApiKeysQuery();
  const [createApiKey, { isLoading: creating }] = useCreateApiKeyMutation();
  const [deleteApiKey] = useDeleteApiKeyMutation();

  const keys = data?.keys ?? [];

  const [error, setError] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [newKeyName, setNewKeyName] = useState('');
  const [rawToken, setRawToken] = useState('');
  const [copied, setCopied] = useState(false);
  const [revoking, setRevoking] = useState<string | null>(null);

  const handleCreate = async () => {
    if (!newKeyName.trim()) return;
    setError('');
    try {
      const res = await createApiKey({ name: newKeyName.trim() }).unwrap();
      setRawToken(res.rawToken);
      setNewKeyName('');
    } catch {
      setError(t('errors.generic'));
    }
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(rawToken);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDone = () => {
    setRawToken('');
    setShowCreate(false);
  };

  const handleRevoke = async (keyId: string) => {
    if (!confirm(t('list.confirmRevoke'))) return;
    setRevoking(keyId);
    try {
      await deleteApiKey(keyId).unwrap();
    } catch {
      setError(t('errors.generic'));
    } finally {
      setRevoking(null);
    }
  };

  if (loading) {
    return (
      <section className="max-w-2xl space-y-6">
        <div className="h-8 w-48 animate-shimmer rounded-xl bg-neutral-100" />
        <div className="h-32 animate-shimmer rounded-xl bg-neutral-100" />
      </section>
    );
  }

  return (
    <section className="max-w-2xl space-y-8">
      <div>
        <Typography variant="h2">{t('title')}</Typography>
        <Typography variant="bodySm" className="mt-1 text-neutral-500">
          {t('description')}
        </Typography>
      </div>

      {(error || isError) && (
        <div role="alert" className="flex items-center justify-between rounded-xl border-2 border-red-200 bg-red-50 p-3">
          <Typography variant="bodySm" className="text-red-600">
            {error || t('errors.loadFailed')}
          </Typography>
          <Button variant="ghost" size="sm" className="active:scale-95" onClick={() => { setError(''); refetch(); }}>
            {t('errors.retry')}
          </Button>
        </div>
      )}

      {/* Raw token display after creation */}
      {rawToken && (
        <Card className="border-primary-200 bg-primary-50 p-6">
          <Typography variant="h4" className="text-primary-800">
            {t('created.title')}
          </Typography>
          <Typography variant="bodySm" className="mt-1 text-primary-700">
            {t('created.warning')}
          </Typography>
          <div className="mt-3 flex items-center gap-2">
            <Typography
              variant="code"
              as="code"
              className="flex-1 overflow-x-auto rounded-xl border-2 border-primary-200 bg-white px-3 py-2 font-mono"
            >
              {rawToken}
            </Typography>
            <Button size="sm" className="active:scale-95" onClick={handleCopy}>
              <Copy className="mr-1.5 h-4 w-4" />
              {copied ? t('created.copied') : t('created.copy')}
            </Button>
          </div>
          <div className="mt-3">
            <Button variant="secondary" size="sm" className="active:scale-95" onClick={handleDone}>
              {t('created.done')}
            </Button>
          </div>
        </Card>
      )}

      {/* Create key section */}
      <Card className="p-6">
        {!showCreate ? (
          <Button size="sm" className="active:scale-95" onClick={() => setShowCreate(true)}>
            <Key className="mr-1.5 h-4 w-4" />
            {t('createButton')}
          </Button>
        ) : (
          <div>
            <Typography variant="h4" className="mb-3">
              {t('createModal.title')}
            </Typography>
            <fieldset className="space-y-3">
              <Input
                id="key-name"
                label={t('createModal.nameLabel')}
                value={newKeyName}
                onChange={(e) => setNewKeyName(e.target.value)}
                placeholder={t('createModal.namePlaceholder')}
                disabled={creating}
              />
              <div className="flex gap-2">
                <Button size="sm" className="active:scale-95" onClick={handleCreate} loading={creating}>
                  {creating ? t('createModal.submitting') : t('createModal.submit')}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  className="active:scale-95"
                  onClick={() => {
                    setShowCreate(false);
                    setNewKeyName('');
                  }}
                  disabled={creating}
                >
                  {t('createModal.cancel')}
                </Button>
              </div>
            </fieldset>
          </div>
        )}
      </Card>

      {/* Key list */}
      {keys.length > 0 ? (
        <Card className="overflow-hidden rounded-xl">
          {/* Desktop table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-neutral-100 bg-neutral-50">
                  <th className="px-4 py-3"><Typography variant="label">{t('list.name')}</Typography></th>
                  <th className="px-4 py-3"><Typography variant="label">{t('list.key')}</Typography></th>
                  <th className="px-4 py-3"><Typography variant="label">{t('list.created')}</Typography></th>
                  <th className="px-4 py-3"><Typography variant="label">{t('list.lastUsed')}</Typography></th>
                  <th className="px-4 py-3"><Typography variant="label">{t('list.actions')}</Typography></th>
                </tr>
              </thead>
              <tbody>
                {keys.map((key) => (
                  <tr key={key.keyId} className="border-b border-neutral-50">
                    <td className="px-4 py-3">
                      <Typography variant="bodySm" className="font-medium">{key.name}</Typography>
                    </td>
                    <td className="px-4 py-3">
                      <Typography variant="code" className="rounded-xl bg-neutral-50 px-2 py-1 font-mono">{key.prefix}...</Typography>
                    </td>
                    <td className="px-4 py-3">
                      <Typography variant="bodySm" className="text-neutral-500">{new Date(key.createdAt).toLocaleDateString()}</Typography>
                    </td>
                    <td className="px-4 py-3">
                      <Typography variant="bodySm" className="text-neutral-500">
                        {key.lastUsedAt ? new Date(key.lastUsedAt).toLocaleDateString() : t('list.never')}
                      </Typography>
                    </td>
                    <td className="px-4 py-3">
                      <Button variant="danger" size="sm" className="active:scale-95" onClick={() => handleRevoke(key.keyId)} loading={revoking === key.keyId}>
                        <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                        {t('list.revoke')}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* Mobile card list */}
          <ul className="divide-y divide-neutral-100 md:hidden">
            {keys.map((key) => (
              <li key={key.keyId} className="px-4 py-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <Typography variant="bodySm" className="font-medium">{key.name}</Typography>
                    <Typography variant="code" className="mt-0.5 rounded-xl bg-neutral-50 px-2 py-0.5 font-mono text-xs">{key.prefix}...</Typography>
                  </div>
                  <Button variant="danger" size="sm" className="active:scale-95" onClick={() => handleRevoke(key.keyId)} loading={revoking === key.keyId}>
                    <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                    {t('list.revoke')}
                  </Button>
                </div>
                <Typography variant="bodyXs" className="mt-1 text-neutral-400">
                  {new Date(key.createdAt).toLocaleDateString()}
                  {key.lastUsedAt ? ` · ${new Date(key.lastUsedAt).toLocaleDateString()}` : ''}
                </Typography>
              </li>
            ))}
          </ul>
        </Card>
      ) : (
        <EmptyState
          icon={<Key className="h-8 w-8" />}
          title={t('list.empty')}
        />
      )}

      {/* Chrome Extension info */}
      <Card className="p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50">
            <Globe className="h-6 w-6 text-primary-500" />
          </div>
          <div>
            <Typography variant="h4">{t('extension.title')}</Typography>
            <Typography variant="bodySm" className="text-neutral-500">
              {t('extension.description')}
            </Typography>
          </div>
        </div>
        <ol className="mt-4 list-inside list-decimal space-y-1">
          <li>
            <Typography variant="bodySm" as="span" className="text-neutral-600">
              {t('extension.step1')}
            </Typography>
          </li>
          <li>
            <Typography variant="bodySm" as="span" className="text-neutral-600">
              {t('extension.step2')}
            </Typography>
          </li>
          <li>
            <Typography variant="bodySm" as="span" className="text-neutral-600">
              {t('extension.step3')}
            </Typography>
          </li>
        </ol>
      </Card>
    </section>
  );
}
