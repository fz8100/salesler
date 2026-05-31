'use client';

import { useState, useEffect, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { apiClient } from '@/lib/apiClient';
import { getUser } from '@/lib/authClient';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card from '@/components/Card';
import InviteModal from './InviteModal';

interface Member {
  userId: string;
  email: string;
  name: string;
  role: string;
  joinedAt: string;
}

interface MembersResponse {
  members: Member[];
  totalSeats: number;
  usedSeats: number;
  tier: string;
}

interface Invite {
  id: string;
  email: string;
  role: string;
  status: string;
  createdAt: string;
  expiresAt: string;
}

interface InvitesResponse {
  invites: Invite[];
}

export default function TeamSettingsPage() {
  const t = useTranslations('settings.team');
  const user = getUser();
  const isOwner = user?.role === 'owner';

  const [members, setMembers] = useState<Member[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [totalSeats, setTotalSeats] = useState(0);
  const [usedSeats, setUsedSeats] = useState(0);
  const [tier, setTier] = useState('');
  const [loading, setLoading] = useState(true);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    if (!user?.workspaceId) return;
    try {
      const [membersRes, invitesRes] = await Promise.all([
        apiClient.get<MembersResponse>(`/workspaces/${user.workspaceId}/members`),
        isOwner
          ? apiClient.get<InvitesResponse>(`/workspaces/${user.workspaceId}/invites`)
          : Promise.resolve({ invites: [] } as InvitesResponse),
      ]);
      setMembers(membersRes.members);
      setTotalSeats(membersRes.totalSeats);
      setUsedSeats(membersRes.usedSeats);
      setTier(membersRes.tier);
      setInvites(invitesRes.invites);
    } catch {
      setError(t('errors.generic'));
    } finally {
      setLoading(false);
    }
  }, [user?.workspaceId, isOwner, t]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRemoveMember = async (member: Member) => {
    if (!user?.workspaceId) return;
    if (!window.confirm(t('confirmRemove', { name: member.name || member.email }))) {
      return;
    }
    try {
      await apiClient.post(
        `/workspaces/${user.workspaceId}/members/${member.userId}/remove`,
      );
      loadData();
    } catch {
      setError(t('errors.generic'));
    }
  };

  const handleCancelInvite = async (inviteId: string) => {
    if (!user?.workspaceId) return;
    if (!window.confirm(t('confirmCancel'))) return;
    try {
      await apiClient.delete(`/workspaces/${user.workspaceId}/invites/${inviteId}`);
      loadData();
    } catch {
      setError(t('errors.generic'));
    }
  };

  const handleRoleChange = async (member: Member, newRole: string) => {
    if (!user?.workspaceId) return;
    try {
      await apiClient.patch(
        `/workspaces/${user.workspaceId}/members/${member.userId}`,
        { role: newRole },
      );
      loadData();
    } catch {
      setError(t('errors.generic'));
    }
  };

  if (loading) {
    return (
      <div className="max-w-3xl space-y-6">
        <div className="h-8 w-48 animate-pulse rounded bg-slate-100" />
        <div className="h-20 animate-pulse rounded-xl bg-slate-100" />
        <div className="h-48 animate-pulse rounded-xl bg-slate-100" />
      </div>
    );
  }

  const pendingInvites = invites.filter((inv) => inv.status === 'pending');
  const seatPct = totalSeats > 0 ? (usedSeats / totalSeats) * 100 : 0;
  const seatColor = seatPct >= 100 ? 'bg-red-500' : seatPct >= 80 ? 'bg-amber-500' : 'bg-accent-500';

  return (
    <div className="max-w-3xl space-y-8">
      <div className="flex items-center justify-between">
        <Typography variant="h2">{t('title')}</Typography>
        {isOwner && (
          <Button size="sm" onClick={() => setShowInviteModal(true)}>
            {t('inviteButton')}
          </Button>
        )}
      </div>

      {error && (
        <div role="alert" className="rounded border border-red-200 bg-red-50 p-3">
          <Typography variant="bodySm" className="text-red-600">
            {error}
          </Typography>
        </div>
      )}

      {/* Seat Usage Banner */}
      <Card className="p-4">
        <div className="flex items-center justify-between">
          <Typography variant="bodySm" className="text-slate-600">
            {t('seatUsage', { used: usedSeats, total: totalSeats })}
          </Typography>
          <Typography variant="caption">
            {t('plan', { tier: tier.charAt(0).toUpperCase() + tier.slice(1) })}
          </Typography>
        </div>
        <div className="mt-2 h-2 rounded-full bg-slate-100">
          <div
            className={`h-2 rounded-full transition-all ${seatColor}`}
            style={{ width: `${Math.min(seatPct, 100)}%` }}
          />
        </div>
      </Card>

      {/* Active Members */}
      <section>
        <Typography variant="h5" className="mb-3">
          {t('activeMembers')}
        </Typography>
        {members.length <= 1 && !isOwner ? (
          <Card className="p-6 text-center">
            <Typography variant="bodySm" className="text-slate-500">
              {t('emptyTeam')}
            </Typography>
          </Card>
        ) : (
          <Card className="overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50">
                  <th className="px-4 py-3"><Typography variant="label">{t('columns.name')}</Typography></th>
                  <th className="px-4 py-3"><Typography variant="label">{t('columns.email')}</Typography></th>
                  <th className="px-4 py-3"><Typography variant="label">{t('columns.role')}</Typography></th>
                  <th className="px-4 py-3"><Typography variant="label">{t('columns.joined')}</Typography></th>
                  {isOwner && (
                    <th className="px-4 py-3"><Typography variant="label">{t('columns.actions')}</Typography></th>
                  )}
                </tr>
              </thead>
              <tbody>
                {members.map((member) => (
                  <tr key={member.userId} className="border-b border-slate-50">
                    <td className="px-4 py-3">
                      <Typography variant="bodySm" className="font-medium">
                        {member.name || '-'}
                      </Typography>
                    </td>
                    <td className="px-4 py-3">
                      <Typography variant="bodySm" className="text-slate-600">{member.email}</Typography>
                    </td>
                    <td className="px-4 py-3">
                      <Typography variant="bodyXs" as="span" className="inline-block rounded-full bg-slate-100 px-2 py-0.5 font-medium capitalize">
                        {member.role === 'owner' ? t('roleOwner') : t('roleMember')}
                      </Typography>
                    </td>
                    <td className="px-4 py-3">
                      <Typography variant="bodySm" className="text-slate-500">
                        {new Date(member.joinedAt).toLocaleDateString()}
                      </Typography>
                    </td>
                    {isOwner && (
                      <td className="px-4 py-3">
                        {member.userId !== user?.id && (
                          <div className="flex gap-2">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() =>
                                handleRoleChange(
                                  member,
                                  member.role === 'owner' ? 'member' : 'owner',
                                )
                              }
                            >
                              {t('actions.changeRole')}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-red-600 hover:text-red-700"
                              onClick={() => handleRemoveMember(member)}
                            >
                              {t('actions.remove')}
                            </Button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </section>

      {/* Pending Invites */}
      {isOwner && (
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
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50">
                    <th className="px-4 py-3"><Typography variant="label">{t('columns.email')}</Typography></th>
                    <th className="px-4 py-3"><Typography variant="label">{t('columns.role')}</Typography></th>
                    <th className="px-4 py-3"><Typography variant="label">{t('columns.sent')}</Typography></th>
                    <th className="px-4 py-3"><Typography variant="label">{t('columns.expires')}</Typography></th>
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
                        <Typography variant="bodySm" className="text-slate-500">
                          {new Date(invite.createdAt).toLocaleDateString()}
                        </Typography>
                      </td>
                      <td className="px-4 py-3">
                        <Typography variant="bodySm" className="text-slate-500">
                          {new Date(invite.expiresAt).toLocaleDateString()}
                        </Typography>
                      </td>
                      <td className="px-4 py-3">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-red-600 hover:text-red-700"
                          onClick={() => handleCancelInvite(invite.id)}
                        >
                          {t('actions.cancelInvite')}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </section>
      )}

      {/* Invite Modal */}
      {showInviteModal && (
        <InviteModal
          onClose={() => setShowInviteModal(false)}
          onSuccess={() => {
            setShowInviteModal(false);
            loadData();
          }}
        />
      )}
    </div>
  );
}
