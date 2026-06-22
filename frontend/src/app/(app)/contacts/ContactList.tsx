'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import Badge from '@/components/Badge';
import Button from '@/components/Button';
import Table, { type Column } from '@/components/Table';
import { Mail, Phone, Target } from 'lucide-react';
import Typography from '@/components/Typography';

interface Contact {
  contactId: string;
  firstName: string;
  lastName: string;
  displayName: string;
  email: string;
  phone?: string;
  companyName?: string;
  tags: string[];
  createdAt: string;
}

interface ContactListProps {
  contacts: Contact[];
  cursor?: string;
  loadingMore: boolean;
  onLoadMore: () => void;
  columns: {
    name: string;
    email: string;
    company: string;
    phone: string;
    tags: string;
    added: string;
  };
  loadMoreLabel: string;
  selectedIds?: Set<string>;
  onToggleSelect?: (id: string) => void;
  onToggleAll?: () => void;
}

function AvatarInitials({ firstName, lastName }: { firstName?: string; lastName?: string }) {
  const initials = `${(firstName?.[0] ?? '').toUpperCase()}${(lastName?.[0] ?? '').toUpperCase()}`;
  return (
    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-primary-400 to-primary-600 text-xs font-semibold text-white shadow-sm transition-all duration-200">
      {initials}
    </div>
  );
}

export default function ContactList({
  contacts,
  cursor,
  loadingMore,
  onLoadMore,
  columns: colLabels,
  loadMoreLabel,
  selectedIds,
  onToggleSelect,
  onToggleAll,
}: ContactListProps) {
  const t = useTranslations('common');
  const router = useRouter();

  const handleClick = (contactId: string) => {
    router.push(`/contacts/${contactId}`);
  };

  const allSelected = contacts.length > 0 && selectedIds?.size === contacts.length;

  const checkboxColumn: Column<Contact>[] = onToggleSelect
    ? [
        {
          header: '',
          accessor: '__select' as keyof Contact,
          width: '40px',
          render: (row) => (
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-neutral-300 text-primary-600 focus:ring-primary-500"
              checked={selectedIds?.has(row.contactId) ?? false}
              onChange={(e) => { e.stopPropagation(); onToggleSelect(row.contactId); }}
              onClick={(e) => e.stopPropagation()}
            />
          ),
        },
      ]
    : [];

  const tableColumns: Column<Contact>[] = [
    ...checkboxColumn,
    {
      header: colLabels.name,
      accessor: 'displayName',
      sortable: true,
      render: (row) => (
        <div className="group flex items-center gap-3">
          <button
            type="button"
            className="flex items-center gap-3 transition-all duration-200 hover:opacity-80"
            onClick={() => handleClick(row.contactId)}
          >
            <AvatarInitials firstName={row.firstName} lastName={row.lastName} />
            <Typography variant="bodySm" className="font-medium text-neutral-900">{row.displayName}</Typography>
          </button>
          {/* Hover actions */}
          <div className="ml-auto hidden items-center gap-1 opacity-0 transition-opacity group-hover:flex group-hover:opacity-100">
            {row.email && (
              <a
                href={`mailto:${row.email}`}
                onClick={(e) => e.stopPropagation()}
                className="flex h-6 w-6 items-center justify-center rounded text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-600"
                title={t('email')}
              >
                <Mail className="h-3.5 w-3.5" />
              </a>
            )}
            {row.phone && (
              <a
                href={`tel:${row.phone}`}
                onClick={(e) => e.stopPropagation()}
                className="flex h-6 w-6 items-center justify-center rounded text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-600"
                title={t('call')}
              >
                <Phone className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        </div>
      ),
    },
    {
      header: colLabels.email,
      accessor: 'email',
      sortable: true,
      render: (row) => (
        <Typography variant="bodySm" className="text-neutral-600">{row.email}</Typography>
      ),
    },
    {
      header: colLabels.company,
      accessor: 'companyName',
      sortable: true,
      render: (row) => (
        <Typography variant="bodySm" className="text-neutral-600">{row.companyName || '-'}</Typography>
      ),
    },
    {
      header: colLabels.phone,
      accessor: 'phone',
      className: 'hidden lg:table-cell',
      render: (row) => (
        <Typography variant="bodySm" className="text-neutral-500">{row.phone || '-'}</Typography>
      ),
    },
    {
      header: colLabels.tags,
      accessor: 'tags',
      className: 'hidden lg:table-cell',
      render: (row) => (
        <div className="flex flex-wrap gap-1">
          {row.tags.slice(0, 3).map((tag) => (
            <Badge key={tag} size="sm" variant="default">
              {tag}
            </Badge>
          ))}
          {row.tags.length > 3 && (
            <Badge size="sm" variant="info">
              +{row.tags.length - 3}
            </Badge>
          )}
        </div>
      ),
    },
    {
      header: colLabels.added,
      accessor: 'createdAt',
      sortable: true,
      className: 'hidden xl:table-cell',
      render: (row) => (
        <Typography variant="bodySm" className="text-neutral-500">
          {new Date(row.createdAt).toLocaleDateString()}
        </Typography>
      ),
    },
  ];

  return (
    <div>
      {/* Select all */}
      {onToggleAll && (
        <div className="mb-2 flex items-center gap-2 px-1">
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-neutral-300 text-primary-600 focus:ring-primary-500"
            checked={allSelected}
            onChange={onToggleAll}
          />
          <Typography variant="bodyXs" className="text-neutral-500">
            {allSelected ? t('deselectAll') : t('selectAll')}
            {selectedIds && selectedIds.size > 0 && ` (${selectedIds.size})`}
          </Typography>
        </div>
      )}
      {/* Desktop table */}
      <div className="hidden md:block">
        <Table<Contact>
          columns={tableColumns}
          data={contacts}
          keyExtractor={(row) => row.contactId}
        />
      </div>

      {/* Mobile card list */}
      <ul className="divide-y divide-neutral-100 rounded-xl border border-neutral-200 bg-white shadow-ambient md:hidden">
        {contacts.map((contact) => (
          <li key={contact.contactId}>
            <button
              type="button"
              className="flex w-full items-start gap-3 px-4 py-3 text-left transition-all duration-200 hover:bg-neutral-50"
              onClick={() => handleClick(contact.contactId)}
            >
              <AvatarInitials firstName={contact.firstName} lastName={contact.lastName} />
              <div className="min-w-0 flex-1">
                <Typography variant="bodySm" className="truncate font-medium text-neutral-900">
                  {contact.displayName}
                </Typography>
                <Typography variant="bodyXs" className="truncate text-neutral-500">
                  {contact.email}
                </Typography>
                {contact.companyName && (
                  <Typography variant="bodyXs" className="truncate text-neutral-400">
                    {contact.companyName}
                  </Typography>
                )}
              </div>
            </button>
          </li>
        ))}
      </ul>

      {cursor && (
        <div className="mt-3 text-center">
          <Button variant="ghost" size="sm" loading={loadingMore} onClick={onLoadMore}>
            {loadMoreLabel}
          </Button>
        </div>
      )}
    </div>
  );
}
