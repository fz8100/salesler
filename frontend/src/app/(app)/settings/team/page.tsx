'use client';

import { useTranslations } from 'next-intl';
import { UserPlus, AlertCircle, LogOut } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import {
  useListMembersQuery,
  useListInvitesQuery,
  useUpdateMemberRoleMutation,
  useRemoveMemberMutation,
  useCancelInviteMutation,
  useLeaveWorkspaceMutation,
} from '@/store/api/settingsApi';
import { logoutWithRedirect } from '@/store/slices/authSlice';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card from '@/components/Card';
import InviteModal from './InviteModal';
import MemberList from './MemberList';
import InviteList from './InviteList';
import type { Member } from './MemberList';
import type { Invite } from './InviteList';
import { useState } from 'react';

export default function TeamSettingsPage() {
  const t = useTranslations('settings.team');
  const user = useAppSelector((s) => s.auth.user);
  const workspaceId = user?.workspaceId ?? '';
  const isOwner = user?.role === 'owner';

  const [showInviteModal, setShowInviteModal] = useState(false);
  const [error, setError] = useState('');
  const [confirmRemoveMember, setConfirmRemoveMember] = useState<Member | null>(null);
  const [confirmCancelInviteId, setConfirmCancelInviteId] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const { data: membersData, isLoading: membersLoading } = useListMembersQuery(workspaceId, {
    skip: !workspaceId,
  });
  const { data: invitesData, isLoading: invitesLoading } = useListInvitesQuery(workspaceId, {
    skip: !workspaceId || !isOwner,
  });

  const dispatch = useAppDispatch();
  const router = useRouter();
  const [leaveWorkspace] = useLeaveWorkspaceMutation();

  const [updateMemberRole] = useUpdateMemberRoleMutation();
  const [removeMember] = useRemoveMemberMutation();
  const [cancelInvite] = useCancelInviteMutation();

  const loading = membersLoading || (isOwner && invitesLoading);

  const members: Member[] = (membersData?.members ?? []).map((m) => ({
    userId: m.userId,
    email: m.email,
    name: m.name,
    role: m.role,
    joinedAt: m.joinedAt,
  }));

  // Map settingsApi Invite (inviteId) to InviteList's Invite shape (id)
  const invites: Invite[] = (invitesData?.invites ?? []).map((inv) => ({
    id: inv.inviteId,
    email: inv.email,
    role: inv.role,
    status: inv.status,
    createdAt: inv.createdAt,
    expiresAt: inv.createdAt, // fallback; backend may not expose expiresAt separately
  }));

  const totalSeats = membersData?.totalSeats ?? 0;
  const usedSeats = membersData?.usedSeats ?? 0;
  const tier = membersData?.tier ?? '';

  const handleRemoveMember = (member: Member) => {
    if (!workspaceId) return;
    setConfirmRemoveMember(member);
  };

  const handleRemoveMemberConfirm = async () => {
    if (!workspaceId || !confirmRemoveMember) return;
    const member = confirmRemoveMember;
    setConfirmRemoveMember(null);
    try {
      await removeMember({ workspaceId, memberId: member.userId }).unwrap();
    } catch {
      setError(t('errors.generic'));
    }
  };

  const handleCancelInvite = (inviteId: string) => {
    if (!workspaceId) return;
    setConfirmCancelInviteId(inviteId);
  };

  const handleCancelInviteConfirm = async () => {
    if (!workspaceId || !confirmCancelInviteId) return;
    const inviteId = confirmCancelInviteId;
    setConfirmCancelInviteId(null);
    try {
      await cancelInvite({ workspaceId, inviteId }).unwrap();
    } catch {
      setError(t('errors.generic'));
    }
  };

  const handleRoleChange = async (member: Member, newRole: string) => {
    if (!workspaceId) return;
    try {
      await updateMemberRole({ workspaceId, memberId: member.userId, role: newRole }).unwrap();
    } catch {
      setError(t('errors.generic'));
    }
  };

  const handleLeave = async () => {
    if (!workspaceId) return;
    setLeaving(true);
    try {
      await leaveWorkspace({ workspaceId }).unwrap();
      // Redirect to dashboard or workspace list after leaving
      dispatch(logoutWithRedirect());
    } catch {
      setError(t('errors.generic'));
      setConfirmLeave(false);
    } finally {
      setLeaving(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-3xl space-y-6">
        <div className="h-8 w-48 animate-shimmer rounded-xl bg-neutral-100" />
        <div className="h-20 animate-shimmer rounded-xl bg-neutral-100" />
        <div className="h-48 animate-shimmer rounded-xl bg-neutral-100" />
      </div>
    );
  }

  const seatPct = totalSeats > 0 ? (usedSeats / totalSeats) * 100 : 0;
  const seatColor = seatPct >= 100 ? 'bg-red-500' : seatPct >= 80 ? 'bg-amber-500' : 'bg-primary-500';

  return (
    <div className="max-w-3xl space-y-8">
      <div className="flex items-center justify-between">
        <Typography variant="h2">{t('title')}</Typography>
        {isOwner && (
          <Button
            size="sm"
            onClick={() => setShowInviteModal(true)}
            iconLeft={<UserPlus className="h-4 w-4" />}
            className="active:scale-95 transition-all duration-200"
          >
            {t('inviteButton')}
          </Button>
        )}
      </div>

      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-xl border-2 border-red-200 bg-red-50 p-3">
          <AlertCircle className="h-4 w-4 shrink-0 text-red-500" />
          <Typography variant="bodySm" className="text-red-600">
            {error}
          </Typography>
        </div>
      )}

      {/* Seat Usage Banner */}
      <Card className="rounded-xl p-4">
        <div className="flex items-center justify-between">
          <Typography variant="bodySm" className="text-neutral-600">
            {t('seatUsage', { used: usedSeats, total: totalSeats })}
          </Typography>
          <Typography variant="caption">
            {t('plan', { tier: tier.charAt(0).toUpperCase() + tier.slice(1) })}
          </Typography>
        </div>
        <div className="mt-2 h-2 rounded-full bg-neutral-100">
          <div
            className={`h-2 rounded-full transition-all ${seatColor}`}
            style={{ width: `${Math.min(seatPct, 100)}%` }}
          />
        </div>
      </Card>

      {/* L-13: Inline remove member confirmation */}
      {confirmRemoveMember && (
        <div className="flex items-center gap-3 rounded-xl border-2 border-red-200 bg-red-50 p-3">
          <Typography variant="bodySm" className="text-red-700">
            {t('confirmRemove', { name: confirmRemoveMember.name || confirmRemoveMember.email })}
          </Typography>
          <div className="ml-auto flex gap-2">
            <Button variant="secondary" size="sm" onClick={() => setConfirmRemoveMember(null)}>
              {t('confirmNo')}
            </Button>
            <Button variant="danger" size="sm" onClick={handleRemoveMemberConfirm}>
              {t('confirmYes')}
            </Button>
          </div>
        </div>
      )}

      {/* Active Members */}
      <MemberList
        members={members}
        isOwner={isOwner}
        currentUserId={user?.id}
        onRoleChange={handleRoleChange}
        onRemove={handleRemoveMember}
      />

      {/* L-13: Inline cancel invite confirmation */}
      {confirmCancelInviteId && (
        <div className="flex items-center gap-3 rounded-xl border-2 border-amber-200 bg-amber-50 p-3">
          <Typography variant="bodySm" className="text-amber-700">
            {t('confirmCancel')}
          </Typography>
          <div className="ml-auto flex gap-2">
            <Button variant="secondary" size="sm" onClick={() => setConfirmCancelInviteId(null)}>
              {t('confirmNo')}
            </Button>
            <Button variant="danger" size="sm" onClick={handleCancelInviteConfirm}>
              {t('confirmYes')}
            </Button>
          </div>
        </div>
      )}

      {/* G13: Leave Workspace — visible only to non-owner members */}
      {!isOwner && (
        <Card className="rounded-xl border-red-200 p-4">
          <div className="flex items-center justify-between">
            <div>
              <Typography variant="bodySm" className="font-medium text-neutral-700">
                {t('leaveHeading')}
              </Typography>
              <Typography variant="bodyXs" className="text-neutral-500">
                {t('leaveDescription')}
              </Typography>
            </div>
            {!confirmLeave ? (
              <Button
                variant="danger"
                size="sm"
                onClick={() => setConfirmLeave(true)}
                iconLeft={<LogOut className="h-4 w-4" />}
              >
                {t('leaveButton')}
              </Button>
            ) : (
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" onClick={() => setConfirmLeave(false)}>
                  {t('confirmNo')}
                </Button>
                <Button variant="danger" size="sm" onClick={handleLeave} loading={leaving}>
                  {t('confirmYes')}
                </Button>
              </div>
            )}
          </div>
        </Card>
      )}

      {/* Pending Invites */}
      {isOwner && (
        <InviteList invites={invites} onCancelInvite={handleCancelInvite} />
      )}

      {/* Invite Modal */}
      {showInviteModal && (
        <InviteModal
          onClose={() => setShowInviteModal(false)}
          onSuccess={() => {
            setShowInviteModal(false);
            // RTK tag invalidation handles re-fetch automatically
          }}
        />
      )}
    </div>
  );
}
