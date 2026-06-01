'use client';

import { useTranslations } from 'next-intl';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card from '@/components/Card';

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
        <Card className="p-6 text-center">
          <Typography variant="bodySm" className="text-slate-500">
            {t('emptyTeam')}
          </Typography>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          {/* Desktop table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50">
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
                  <tr key={member.userId} className="border-b border-slate-50">
                    <td className="px-4 py-3">
                      <Typography variant="bodySm" className="font-medium">{member.name || '-'}</Typography>
                    </td>
                    <td className="px-4 py-3">
                      <Typography variant="bodySm" className="text-slate-600">{member.email}</Typography>
                    </td>
                    <td className="px-4 py-3">
                      <Typography variant="bodyXs" as="span" className="inline-block rounded-full bg-slate-100 px-2 py-0.5 font-medium capitalize">
                        {member.role === 'owner' ? t('roleOwner') : t('roleMember')}
                      </Typography>
                    </td>
                    <td className="hidden px-4 py-3 lg:table-cell">
                      <Typography variant="bodySm" className="text-slate-500">
                        {new Date(member.joinedAt).toLocaleDateString()}
                      </Typography>
                    </td>
                    {isOwner && (
                      <td className="px-4 py-3">
                        {member.userId !== currentUserId && (
                          <div className="flex gap-2">
                            <Button variant="ghost" size="sm" onClick={() => onRoleChange(member, member.role === 'owner' ? 'member' : 'owner')}>
                              {t('actions.changeRole')}
                            </Button>
                            <Button variant="ghost" size="sm" className="text-red-600 hover:text-red-700" onClick={() => onRemove(member)}>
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
          <ul className="divide-y divide-slate-100 md:hidden">
            {members.map((member) => (
              <li key={member.userId} className="px-4 py-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <Typography variant="bodySm" className="font-medium">{member.name || member.email}</Typography>
                    {member.name ? (
                      <Typography variant="bodyXs" className="text-slate-500" truncate>{member.email}</Typography>
                    ) : null}
                  </div>
                  <Typography variant="bodyXs" as="span" className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 font-medium capitalize">
                    {member.role === 'owner' ? t('roleOwner') : t('roleMember')}
                  </Typography>
                </div>
                {isOwner && member.userId !== currentUserId && (
                  <div className="mt-2 flex gap-2">
                    <Button variant="ghost" size="sm" onClick={() => onRoleChange(member, member.role === 'owner' ? 'member' : 'owner')}>
                      {t('actions.changeRole')}
                    </Button>
                    <Button variant="ghost" size="sm" className="text-red-600 hover:text-red-700" onClick={() => onRemove(member)}>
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
