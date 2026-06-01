'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Input from '@/components/Input';
import ResponsiveDialog from '@/components/ResponsiveDialog';

interface ReAuthModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (password: string) => Promise<void>;
  title?: string;
  description?: string;
}

export default function ReAuthModal({
  open,
  onClose,
  onConfirm,
  title,
  description,
}: ReAuthModalProps) {
  const t = useTranslations('admin.reauth');
  const tc = useTranslations('common.actions');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await onConfirm(password);
      setPassword('');
      onClose();
    } catch {
      setError(t('wrongPassword'));
    } finally {
      setLoading(false);
    }
  };

  if (!open) return null;

  return (
    <ResponsiveDialog open onClose={onClose} ariaLabel={title ?? t('title')}>
      <div className="p-4">
        <Typography variant="h3" className="mb-2">
          {title ?? t('title')}
        </Typography>
        <Typography variant="bodySm" className="mb-4 text-slate-500">
          {description ?? t('description')}
        </Typography>

        <form onSubmit={handleSubmit} className="space-y-3">
          {error && (
            <div role="alert" className="rounded border border-red-200 bg-red-50 p-2">
              <Typography variant="bodyXs" className="text-red-600">
                {error}
              </Typography>
            </div>
          )}

          <div>
            <Typography variant="label" as="label" htmlFor="reauth-password" className="mb-1 block">
              {t('passwordLabel')}
            </Typography>
            <Input
              id="reauth-password"
              type="password"
              value={password}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPassword(e.target.value)}
              autoFocus
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" type="button" onClick={onClose}>
              {tc('cancel')}
            </Button>
            <Button type="submit" loading={loading} disabled={!password}>
              {loading ? t('confirming') : t('confirm')}
            </Button>
          </div>
        </form>
      </div>
    </ResponsiveDialog>
  );
}
