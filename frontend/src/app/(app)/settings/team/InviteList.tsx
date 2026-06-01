'use client';

import { useTranslations } from 'next-intl';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card from '@/components/Card';

interface Invite {
  id: string;
  email: string;
  role: string;
  status: string;
  createdAt: string;
  expiresAt: string;
}

interface InviteListProps {
  invites: Invite[];
  onCancelInvite: (inviteId: string) => void;
}

export type { Invite };

export default function InviteList({ invites, onCancelInvite }: InviteListProps) {
  const t = useTranslations('settings.team');

  const pendingInvites = invites.filter((inv) => inv.status === 'pending');

  return (
    <section>
      <Typography variant="h5" className="mb-3">
        {t('pendingInvites')}
      </Typography>
      {pendingInvites.length === 0 ? (
        <Card className="p-6 text-center">
          <Typography variant="bodySm" className="text-slate-500">
            {t('noPendingInvites')}
          </Typography>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          {/* Desktop table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50">
                  <th className="px-4 py-3"><Typography variant="label">{t('columns.email')}</Typography></th>
                  <th className="px-4 py-3"><Typography variant="label">{t('columns.role')}</Typography></th>
                  <th className="px-4 py-3"><Typography variant="label">{t('columns.sent')}</Typography></th>
                  <th className="hidden px-4 py-3 lg:table-cell"><Typography variant="label">{t('columns.expires')}</Typography></th>
                  <th className="px-4 py-3"><Typography variant="label">{t('columns.actions')}</Typography></th>
                </tr>
              </thead>
              <tbody>
                {pendingInvites.map((invite) => (
                  <tr key={invite.id} className="border-b border-slate-50">
                    <td className="px-4 py-3">
                      <Typography variant="bodySm" className="font-medium">{invite.email}</Typography>
                    </td>
                    <td className="px-4 py-3">
                      <Typography variant="bodySm" className="capitalize">
                        {invite.role === 'owner' ? t('roleOwner') : t('roleMember')}
                      </Typography>
                    </td>
                    <td className="px-4 py-3">
                      <Typography variant="bodySm" className="text-slate-500">{new Date(invite.createdAt).toLocaleDateString()}</Typography>
                    </td>
                    <td className="hidden px-4 py-3 lg:table-cell">
                      <Typography variant="bodySm" className="text-slate-500">{new Date(invite.expiresAt).toLocaleDateString()}</Typography>
                    </td>
                    <td className="px-4 py-3">
                      <Button variant="ghost" size="sm" className="text-red-600 hover:text-red-700" onClick={() => onCancelInvite(invite.id)}>
                        {t('actions.cancelInvite')}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* Mobile card list */}
          <ul className="divide-y divide-slate-100 md:hidden">
            {pendingInvites.map((invite) => (
              <li key={invite.id} className="px-4 py-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <Typography variant="bodySm" className="font-medium" truncate>{invite.email}</Typography>
                    <Typography variant="bodyXs" className="text-slate-500">
                      {invite.role === 'owner' ? t('roleOwner') : t('roleMember')}
                    </Typography>
                  </div>
                  <Button variant="ghost" size="sm" className="shrink-0 text-red-600 hover:text-red-700" onClick={() => onCancelInvite(invite.id)}>
                    {t('actions.cancelInvite')}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </section>
  );
}
