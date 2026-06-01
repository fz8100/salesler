'use client';

import { useRouter } from 'next/navigation';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card from '@/components/Card';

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
}

export default function ContactList({
  contacts,
  cursor,
  loadingMore,
  onLoadMore,
  columns,
  loadMoreLabel,
}: ContactListProps) {
  const router = useRouter();

  const handleClick = (contactId: string) => {
    router.push(`/contacts/${contactId}`);
  };

  return (
    <Card className="overflow-hidden">
      {/* Desktop table (hidden on mobile) */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50">
              <th className="px-4 py-3"><Typography variant="label">{columns.name}</Typography></th>
              <th className="px-4 py-3"><Typography variant="label">{columns.email}</Typography></th>
              <th className="px-4 py-3"><Typography variant="label">{columns.company}</Typography></th>
              <th className="hidden px-4 py-3 lg:table-cell"><Typography variant="label">{columns.phone}</Typography></th>
              <th className="hidden px-4 py-3 lg:table-cell"><Typography variant="label">{columns.tags}</Typography></th>
              <th className="hidden px-4 py-3 xl:table-cell"><Typography variant="label">{columns.added}</Typography></th>
            </tr>
          </thead>
          <tbody>
            {contacts.map((contact) => (
              <tr
                key={contact.contactId}
                className="cursor-pointer border-b border-slate-50 transition-colors hover:bg-slate-50"
                onClick={() => handleClick(contact.contactId)}
              >
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-accent-100 text-xs font-medium text-accent-700">
                      {(contact.firstName?.[0] ?? '').toUpperCase()}
                      {(contact.lastName?.[0] ?? '').toUpperCase()}
                    </div>
                    <Typography variant="bodySm" as="span" className="font-medium">{contact.displayName}</Typography>
                  </div>
                </td>
                <td className="px-4 py-3"><Typography variant="bodySm" className="text-slate-600">{contact.email}</Typography></td>
                <td className="px-4 py-3">
                  <Typography variant="bodySm" className="text-slate-600">{contact.companyName || '-'}</Typography>
                </td>
                <td className="hidden px-4 py-3 lg:table-cell">
                  <Typography variant="bodySm" className="text-slate-500">{contact.phone || '-'}</Typography>
                </td>
                <td className="hidden px-4 py-3 lg:table-cell">
                  <div className="flex flex-wrap gap-1">
                    {contact.tags.slice(0, 3).map((tag) => (
                      <Typography key={tag} variant="bodyXs" as="span" className="inline-block rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">
                        {tag}
                      </Typography>
                    ))}
                    {contact.tags.length > 3 && (
                      <Typography variant="bodyXs" as="span" className="text-slate-400">+{contact.tags.length - 3}</Typography>
                    )}
                  </div>
                </td>
                <td className="hidden px-4 py-3 xl:table-cell">
                  <Typography variant="bodySm" className="text-slate-500">{new Date(contact.createdAt).toLocaleDateString()}</Typography>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile card list (visible on mobile only) */}
      <ul className="divide-y divide-slate-100 md:hidden">
        {contacts.map((contact) => (
          <li key={contact.contactId}>
            <button
              type="button"
              className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50"
              onClick={() => handleClick(contact.contactId)}
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-100 text-sm font-medium text-accent-700">
                {(contact.firstName?.[0] ?? '').toUpperCase()}
                {(contact.lastName?.[0] ?? '').toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <Typography variant="bodySm" className="font-medium" truncate>
                  {contact.displayName}
                </Typography>
                <Typography variant="bodyXs" className="text-slate-500" truncate>
                  {contact.email}
                </Typography>
                {contact.companyName ? (
                  <Typography variant="bodyXs" className="text-slate-400" truncate>
                    {contact.companyName}
                  </Typography>
                ) : null}
              </div>
            </button>
          </li>
        ))}
      </ul>

      {cursor && (
        <div className="border-t border-slate-100 p-3 text-center">
          <Button variant="ghost" size="sm" loading={loadingMore} onClick={onLoadMore}>
            {loadMoreLabel}
          </Button>
        </div>
      )}
    </Card>
  );
}
