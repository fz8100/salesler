'use client';

import { useState, useEffect, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { apiClient } from '@/lib/apiClient';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Input from '@/components/Input';
import Card from '@/components/Card';

interface ApiKey {
  keyId: string;
  name: string;
  prefix: string;
  createdAt: string;
  lastUsedAt?: string;
}

export default function ApiKeysPage() {
  const t = useTranslations('settings.apiKeys');
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [newKeyName, setNewKeyName] = useState('');
  const [creating, setCreating] = useState(false);
  const [rawToken, setRawToken] = useState('');
  const [copied, setCopied] = useState(false);
  const [revoking, setRevoking] = useState<string | null>(null);

  const loadKeys = useCallback(async () => {
    try {
      const res = await apiClient.get<{ keys: ApiKey[] }>('/api-keys');
      setKeys(res.keys);
      setError('');
    } catch {
      setError(t('errors.loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    loadKeys();
  }, [loadKeys]);

  const handleCreate = async () => {
    if (!newKeyName.trim()) return;
    setCreating(true);
    setError('');
    try {
      const res = await apiClient.post<{ key: ApiKey; rawToken: string }>('/api-keys', {
        name: newKeyName.trim(),
      });
      setRawToken(res.rawToken);
      setNewKeyName('');
      await loadKeys();
    } catch {
      setError(t('errors.generic'));
    } finally {
      setCreating(false);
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
      await apiClient.delete(`/api-keys/${keyId}`);
      await loadKeys();
    } catch {
      setError(t('errors.generic'));
    } finally {
      setRevoking(null);
    }
  };

  if (loading) {
    return (
      <section className="max-w-2xl space-y-6">
        <div className="h-8 w-48 animate-pulse rounded bg-slate-100" />
        <div className="h-32 animate-pulse rounded-xl bg-slate-100" />
      </section>
    );
  }

  return (
    <section className="max-w-2xl space-y-8">
      <div>
        <Typography variant="h2">{t('title')}</Typography>
        <Typography variant="bodySm" className="mt-1 text-slate-500">
          {t('description')}
        </Typography>
      </div>

      {error && (
        <div role="alert" className="flex items-center justify-between rounded border border-red-200 bg-red-50 p-3">
          <Typography variant="bodySm" className="text-red-600">
            {error}
          </Typography>
          <Button variant="ghost" size="sm" onClick={loadKeys}>
            {t('errors.retry')}
          </Button>
        </div>
      )}

      {/* Raw token display after creation */}
      {rawToken && (
        <Card className="border-emerald-200 bg-emerald-50 p-6">
          <Typography variant="h4" className="text-emerald-800">
            {t('created.title')}
          </Typography>
          <Typography variant="bodySm" className="mt-1 text-emerald-700">
            {t('created.warning')}
          </Typography>
          <div className="mt-3 flex items-center gap-2">
            <Typography
              variant="code"
              as="code"
              className="flex-1 overflow-x-auto rounded border border-emerald-200 bg-white px-3 py-2"
            >
              {rawToken}
            </Typography>
            <Button size="sm" onClick={handleCopy}>
              {copied ? t('created.copied') : t('created.copy')}
            </Button>
          </div>
          <div className="mt-3">
            <Button variant="secondary" size="sm" onClick={handleDone}>
              {t('created.done')}
            </Button>
          </div>
        </Card>
      )}

      {/* Create key section */}
      <Card className="p-6">
        {!showCreate ? (
          <Button size="sm" onClick={() => setShowCreate(true)}>
            {t('createButton')}
          </Button>
        ) : (
          <div>
            <Typography variant="h4" className="mb-3">
              {t('createModal.title')}
            </Typography>
            <fieldset className="space-y-3">
              <div>
                <Typography as="label" variant="label" htmlFor="key-name" className="mb-1 block">
                  {t('createModal.nameLabel')}
                </Typography>
                <Input
                  id="key-name"
                  value={newKeyName}
                  onChange={(e) => setNewKeyName(e.target.value)}
                  placeholder={t('createModal.namePlaceholder')}
                  disabled={creating}
                />
              </div>
              <div className="flex gap-2">
                <Button size="sm" onClick={handleCreate} loading={creating}>
                  {creating ? t('createModal.submitting') : t('createModal.submit')}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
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
        <Card className="overflow-hidden">
          {/* Desktop table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50">
                  <th className="px-4 py-3"><Typography variant="label">{t('list.name')}</Typography></th>
                  <th className="px-4 py-3"><Typography variant="label">{t('list.key')}</Typography></th>
                  <th className="px-4 py-3"><Typography variant="label">{t('list.created')}</Typography></th>
                  <th className="px-4 py-3"><Typography variant="label">{t('list.lastUsed')}</Typography></th>
                  <th className="px-4 py-3"><Typography variant="label">{t('list.actions')}</Typography></th>
                </tr>
              </thead>
              <tbody>
                {keys.map((key) => (
                  <tr key={key.keyId} className="border-b border-slate-50">
                    <td className="px-4 py-3">
                      <Typography variant="bodySm" className="font-medium">{key.name}</Typography>
                    </td>
                    <td className="px-4 py-3">
                      <Typography variant="code">{key.prefix}...</Typography>
                    </td>
                    <td className="px-4 py-3">
                      <Typography variant="bodySm" className="text-slate-500">{new Date(key.createdAt).toLocaleDateString()}</Typography>
                    </td>
                    <td className="px-4 py-3">
                      <Typography variant="bodySm" className="text-slate-500">
                        {key.lastUsedAt ? new Date(key.lastUsedAt).toLocaleDateString() : t('list.never')}
                      </Typography>
                    </td>
                    <td className="px-4 py-3">
                      <Button variant="danger" size="sm" onClick={() => handleRevoke(key.keyId)} loading={revoking === key.keyId}>
                        {t('list.revoke')}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* Mobile card list */}
          <ul className="divide-y divide-slate-100 md:hidden">
            {keys.map((key) => (
              <li key={key.keyId} className="px-4 py-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <Typography variant="bodySm" className="font-medium">{key.name}</Typography>
                    <Typography variant="code" className="mt-0.5 text-xs">{key.prefix}...</Typography>
                  </div>
                  <Button variant="danger" size="sm" onClick={() => handleRevoke(key.keyId)} loading={revoking === key.keyId}>
                    {t('list.revoke')}
                  </Button>
                </div>
                <Typography variant="bodyXs" className="mt-1 text-slate-400">
                  {new Date(key.createdAt).toLocaleDateString()}
                  {key.lastUsedAt ? ` · ${new Date(key.lastUsedAt).toLocaleDateString()}` : ''}
                </Typography>
              </li>
            ))}
          </ul>
        </Card>
      ) : (
        <Card className="p-6">
          <Typography variant="bodySm" className="text-slate-500">
            {t('list.empty')}
          </Typography>
        </Card>
      )}

      {/* Chrome Extension info */}
      <Card className="p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent-50">
            <svg className="h-6 w-6 text-accent-500" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z" />
            </svg>
          </div>
          <div>
            <Typography variant="h4">{t('extension.title')}</Typography>
            <Typography variant="bodySm" className="text-slate-500">
              {t('extension.description')}
            </Typography>
          </div>
        </div>
        <ol className="mt-4 list-inside list-decimal space-y-1">
          <li>
            <Typography variant="bodySm" as="span" className="text-slate-600">
              {t('extension.step1')}
            </Typography>
          </li>
          <li>
            <Typography variant="bodySm" as="span" className="text-slate-600">
              {t('extension.step2')}
            </Typography>
          </li>
          <li>
            <Typography variant="bodySm" as="span" className="text-slate-600">
              {t('extension.step3')}
            </Typography>
          </li>
        </ol>
      </Card>
    </section>
  );
}
