'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Input from '@/components/Input';
import ResponsiveDialog from '@/components/ResponsiveDialog';
import { Lock } from 'lucide-react';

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
  const [attempts, setAttempts] = useState(0);
  const [lockedUntil, setLockedUntil] = useState(0);

  const isLocked = lockedUntil > Date.now();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLocked) return;
    setError('');
    setLoading(true);
    try {
      await onConfirm(password);
      setPassword('');
      setAttempts(0);
      onClose();
    } catch {
      const newAttempts = attempts + 1;
      setAttempts(newAttempts);
      if (newAttempts >= 5) {
        setLockedUntil(Date.now() + 60_000);
        setError(t('tooManyAttempts') ?? 'Too many attempts. Try again in 60 seconds.');
        setTimeout(() => setLockedUntil(0), 60_000);
      } else {
        setError(t('wrongPassword'));
      }
    } finally {
      setLoading(false);
    }
  };

  if (!open) return null;

  return (
    <ResponsiveDialog open onClose={onClose} ariaLabel={title ?? t('title')}>
      <div className="p-5">
        <Typography variant="h3" className="mb-2">
          {title ?? t('title')}
        </Typography>
        <Typography variant="bodySm" className="mb-4 text-slate-500">
          {description ?? t('description')}
        </Typography>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            id="reauth-password"
            type="password"
            label={t('passwordLabel')}
            value={password}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPassword(e.target.value)}
            error={error || undefined}
            leftIcon={<Lock className="h-4 w-4" />}
            autoFocus
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" type="button" onClick={onClose}>
              {tc('cancel')}
            </Button>
            <Button type="submit" loading={loading} disabled={!password || isLocked}>
              {loading ? t('confirming') : t('confirm')}
            </Button>
          </div>
        </form>
      </div>
    </ResponsiveDialog>
  );
}
