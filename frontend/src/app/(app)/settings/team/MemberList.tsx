'use client';

import { useTranslations } from 'next-intl';
import { Users } from 'lucide-react';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card from '@/components/Card';
import Badge from '@/components/Badge';
import EmptyState from '@/components/EmptyState';

interface Member {
  userId: string;
  email: string;
  name: string;
  role: string;
  joinedAt: string;
}

interface MemberListProps {
  members: Member[];
  isOwner: boolean;
  currentUserId: string | undefined;
  onRoleChange: (member: Member, newRole: string) => void;
  onRemove: (member: Member) => void;
}

export type { Member };

export default function MemberList({
  members,
  isOwner,
  currentUserId,
  onRoleChange,
  onRemove,
}: MemberListProps) {
  const t = useTranslations('settings.team');

  return (
    <section>
      <Typography variant="h5" className="mb-3">
        {t('activeMembers')}
      </Typography>
      {members.length <= 1 && !isOwner ? (
        <EmptyState
          icon={<Users className="h-7 w-7" />}
          title={t('emptyTeam')}
        />
      ) : (
        <Card className="overflow-hidden rounded-xl">
          {/* Desktop table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-neutral-100 bg-neutral-50">
                  <th className="px-4 py-3"><Typography variant="label">{t('columns.name')}</Typography></th>
                  <th className="px-4 py-3"><Typography variant="label">{t('columns.email')}</Typography></th>
                  <th className="px-4 py-3"><Typography variant="label">{t('columns.role')}</Typography></th>
                  <th className="hidden px-4 py-3 lg:table-cell"><Typography variant="label">{t('columns.joined')}</Typography></th>
                  {isOwner && (
                    <th className="px-4 py-3"><Typography variant="label">{t('columns.actions')}</Typography></th>
                  )}
                </tr>
              </thead>
              <tbody>
                {members.map((member) => (
                  <tr key={member.userId} className="border-b border-neutral-50 transition-all duration-200 hover:bg-neutral-50">
                    <td className="px-4 py-3">
                      <Typography variant="bodySm" className="font-medium">{member.name || '-'}</Typography>
                    </td>
                    <td className="px-4 py-3">
                      <Typography variant="bodySm" className="text-neutral-600">{member.email}</Typography>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={member.role === 'owner' ? 'primary' : 'default'} size="sm">
                        {member.role === 'owner' ? t('roleOwner') : t('roleMember')}
                      </Badge>
                    </td>
                    <td className="hidden px-4 py-3 lg:table-cell">
                      <Typography variant="bodySm" className="text-neutral-500">
                        {new Date(member.joinedAt).toLocaleDateString()}
                      </Typography>
                    </td>
                    {isOwner && (
                      <td className="px-4 py-3">
                        {member.userId !== currentUserId && (
                          <div className="flex gap-2">
                            <Button variant="ghost" size="sm" onClick={() => onRoleChange(member, member.role === 'owner' ? 'member' : 'owner')} className="active:scale-95 transition-all duration-200">
                              {t('actions.changeRole')}
                            </Button>
                            <Button variant="ghost" size="sm" className="text-red-600 hover:text-red-700 active:scale-95 transition-all duration-200" onClick={() => onRemove(member)}>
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
          </div>
          {/* Mobile card list */}
          <ul className="divide-y divide-neutral-100 md:hidden">
            {members.map((member) => (
              <li key={member.userId} className="px-4 py-3 transition-all duration-200 hover:bg-neutral-50">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <Typography variant="bodySm" className="font-medium">{member.name || member.email}</Typography>
                    {member.name ? (
                      <Typography variant="bodyXs" className="text-neutral-500" truncate>{member.email}</Typography>
                    ) : null}
                  </div>
                  <Badge variant={member.role === 'owner' ? 'primary' : 'default'} size="sm">
                    {member.role === 'owner' ? t('roleOwner') : t('roleMember')}
                  </Badge>
                </div>
                {isOwner && member.userId !== currentUserId && (
                  <div className="mt-2 flex gap-2">
                    <Button variant="ghost" size="sm" onClick={() => onRoleChange(member, member.role === 'owner' ? 'member' : 'owner')} className="active:scale-95 transition-all duration-200">
                      {t('actions.changeRole')}
                    </Button>
                    <Button variant="ghost" size="sm" className="text-red-600 hover:text-red-700 active:scale-95 transition-all duration-200" onClick={() => onRemove(member)}>
                      {t('actions.remove')}
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </section>
  );
}
