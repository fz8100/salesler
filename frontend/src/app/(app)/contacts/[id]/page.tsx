'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { apiClient } from '@/lib/apiClient';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card from '@/components/Card';
import Input from '@/components/Input';

interface Contact {
  contactId: string;
  type: 'person';
  firstName: string;
  lastName: string;
  displayName: string;
  email: string;
  phone?: string;
  title?: string;
  companyId?: string;
  companyName?: string;
  tags: string[];
  notes?: string;
  source: string;
  createdAt: string;
  updatedAt: string;
}

interface Company {
  companyId: string;
  name: string;
  domain?: string;
  website?: string;
  industry?: string;
  tags: string[];
  notes?: string;
  source: string;
  peopleCount: number;
  createdAt: string;
  updatedAt: string;
}

type Entity = (Contact & { _kind: 'contact' }) | (Company & { _kind: 'company' });

export default function ContactDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const t = useTranslations('contacts.detail');

  const [entity, setEntity] = useState<Entity | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState('');

  // Edit form state for contacts
  const [editFirstName, setEditFirstName] = useState('');
  const [editLastName, setEditLastName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editCompanyName, setEditCompanyName] = useState('');
  const [editNotes, setEditNotes] = useState('');

  // Edit form state for companies
  const [editName, setEditName] = useState('');
  const [editDomain, setEditDomain] = useState('');
  const [editWebsite, setEditWebsite] = useState('');
  const [editIndustry, setEditIndustry] = useState('');
  const [editCompanyNotes, setEditCompanyNotes] = useState('');

  const loadEntity = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      // Try as contact first; if 404, try as company
      try {
        const contact = await apiClient.get<Contact>(`/contacts/${id}`);
        setEntity({ ...contact, _kind: 'contact' });
        return;
      } catch (err: unknown) {
        if (err && typeof err === 'object' && 'status' in err && (err as { status: number }).status === 404) {
          const company = await apiClient.get<Company>(`/companies/${id}`);
          setEntity({ ...company, _kind: 'company' });
          return;
        }
        throw err;
      }
    } catch {
      setError(t('errors.notFound'));
    } finally {
      setLoading(false);
    }
  }, [id, t]);

  useEffect(() => {
    loadEntity();
  }, [loadEntity]);

  const startEditing = () => {
    if (!entity) return;
    if (entity._kind === 'contact') {
      setEditFirstName(entity.firstName);
      setEditLastName(entity.lastName);
      setEditEmail(entity.email);
      setEditPhone(entity.phone ?? '');
      setEditTitle(entity.title ?? '');
      setEditCompanyName(entity.companyName ?? '');
      setEditNotes(entity.notes ?? '');
    } else {
      setEditName(entity.name);
      setEditDomain(entity.domain ?? '');
      setEditWebsite(entity.website ?? '');
      setEditIndustry(entity.industry ?? '');
      setEditCompanyNotes(entity.notes ?? '');
    }
    setEditing(true);
  };

  const handleSave = async () => {
    if (!entity) return;
    setSaving(true);
    setSaveSuccess('');
    try {
      if (entity._kind === 'contact') {
        await apiClient.patch(`/contacts/${id}`, {
          firstName: editFirstName,
          lastName: editLastName,
          email: editEmail,
          phone: editPhone || undefined,
          title: editTitle || undefined,
          companyName: editCompanyName || undefined,
          notes: editNotes || undefined,
        });
      } else {
        await apiClient.patch(`/companies/${id}`, {
          name: editName,
          domain: editDomain || undefined,
          website: editWebsite || undefined,
          industry: editIndustry || undefined,
          notes: editCompanyNotes || undefined,
        });
      }
      setEditing(false);
      setSaveSuccess(t('saveSuccess'));
      setTimeout(() => setSaveSuccess(''), 3000);
      loadEntity();
    } catch {
      setError(t('errors.generic'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!entity) return;
    const msg =
      entity._kind === 'contact' ? t('confirmDelete') : t('confirmDeleteCompany');
    if (!window.confirm(msg)) return;
    try {
      if (entity._kind === 'contact') {
        await apiClient.delete(`/contacts/${id}`);
      } else {
        await apiClient.delete(`/companies/${id}`);
      }
      router.push('/contacts');
    } catch {
      setError(t('errors.generic'));
    }
  };

  if (loading) {
    return (
      <section className="p-6">
        <div className="h-6 w-32 animate-pulse rounded bg-slate-100" />
        <div className="mt-6 h-48 animate-pulse rounded-xl bg-slate-100" />
        <div className="mt-4 h-32 animate-pulse rounded-xl bg-slate-100" />
      </section>
    );
  }

  if (error && !entity) {
    return (
      <section className="p-6">
        <button
          onClick={() => router.push('/contacts')}
          className="mb-4 flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700"
        >
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
          </svg>
          {t('backToContacts')}
        </button>
        <Card className="p-12 text-center">
          <Typography variant="h3" className="text-slate-400">{error}</Typography>
        </Card>
      </section>
    );
  }

  if (!entity) return null;

  const isContact = entity._kind === 'contact';

  return (
    <section className="p-6">
      {/* Back button */}
      <button
        onClick={() => router.push('/contacts')}
        className="mb-4 flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700"
      >
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
        </svg>
        {t('backToContacts')}
      </button>

      {saveSuccess && (
        <div className="mb-4 rounded border border-green-200 bg-green-50 p-3">
          <Typography variant="bodySm" className="text-green-600">{saveSuccess}</Typography>
        </div>
      )}
      {error && (
        <div className="mb-4 rounded border border-red-200 bg-red-50 p-3">
          <Typography variant="bodySm" className="text-red-600">{error}</Typography>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Main content */}
        <div className="lg:col-span-2">
          {/* Header card */}
          <Card className="p-6">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-4">
                <div
                  className={`flex h-14 w-14 items-center justify-center rounded-full text-lg font-semibold ${
                    isContact
                      ? 'bg-accent-100 text-accent-700'
                      : 'bg-blue-100 text-blue-700'
                  }`}
                >
                  {isContact
                    ? `${(entity.firstName[0] ?? '').toUpperCase()}${(entity.lastName?.[0] ?? '').toUpperCase()}`
                    : (entity.name[0] ?? '').toUpperCase()}
                </div>
                <div>
                  <Typography variant="h2">
                    {isContact ? entity.displayName : entity.name}
                  </Typography>
                  {isContact && entity.title && (
                    <Typography variant="bodySm" className="text-slate-500">
                      {entity.title}
                    </Typography>
                  )}
                  {isContact && entity.companyName && (
                    <Typography variant="bodySm" className="text-slate-500">
                      {entity.companyName}
                    </Typography>
                  )}
                  {!isContact && entity.industry && (
                    <Typography variant="bodySm" className="text-slate-500">
                      {entity.industry}
                    </Typography>
                  )}
                </div>
              </div>
              <div className="flex gap-2">
                {!editing && (
                  <>
                    <Button variant="secondary" size="sm" onClick={startEditing}>
                      {t('editButton')}
                    </Button>
                    <Button variant="danger" size="sm" onClick={handleDelete}>
                      {isContact ? t('deleteButton') : t('deleteCompanyButton')}
                    </Button>
                  </>
                )}
              </div>
            </div>
          </Card>

          {/* Edit form */}
          {editing && (
            <Card className="mt-4 p-6">
              {isContact ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Typography variant="label" as="label" className="mb-1 block">First name</Typography>
                      <Input value={editFirstName} onChange={(e) => setEditFirstName(e.target.value)} />
                    </div>
                    <div>
                      <Typography variant="label" as="label" className="mb-1 block">Last name</Typography>
                      <Input value={editLastName} onChange={(e) => setEditLastName(e.target.value)} />
                    </div>
                  </div>
                  <div>
                    <Typography variant="label" as="label" className="mb-1 block">Email</Typography>
                    <Input type="email" value={editEmail} onChange={(e) => setEditEmail(e.target.value)} />
                  </div>
                  <div>
                    <Typography variant="label" as="label" className="mb-1 block">Job title</Typography>
                    <Input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
                  </div>
                  <div>
                    <Typography variant="label" as="label" className="mb-1 block">Phone</Typography>
                    <Input type="tel" value={editPhone} onChange={(e) => setEditPhone(e.target.value)} />
                  </div>
                  <div>
                    <Typography variant="label" as="label" className="mb-1 block">Company</Typography>
                    <Input value={editCompanyName} onChange={(e) => setEditCompanyName(e.target.value)} />
                  </div>
                  <div>
                    <Typography variant="label" as="label" className="mb-1 block">Notes</Typography>
                    <textarea
                      rows={3}
                      className="w-full rounded border border-slate-300 px-3 py-2 text-sm placeholder-slate-400 focus:border-accent-500 focus:outline-none focus:ring-2 focus:ring-accent-500/20"
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <Button variant="secondary" onClick={() => setEditing(false)}>Cancel</Button>
                    <Button loading={saving} onClick={handleSave}>Save</Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <Typography variant="label" as="label" className="mb-1 block">Company name</Typography>
                    <Input value={editName} onChange={(e) => setEditName(e.target.value)} />
                  </div>
                  <div>
                    <Typography variant="label" as="label" className="mb-1 block">Domain</Typography>
                    <Input value={editDomain} onChange={(e) => setEditDomain(e.target.value)} />
                  </div>
                  <div>
                    <Typography variant="label" as="label" className="mb-1 block">Website</Typography>
                    <Input type="url" value={editWebsite} onChange={(e) => setEditWebsite(e.target.value)} />
                  </div>
                  <div>
                    <Typography variant="label" as="label" className="mb-1 block">Industry</Typography>
                    <Input value={editIndustry} onChange={(e) => setEditIndustry(e.target.value)} />
                  </div>
                  <div>
                    <Typography variant="label" as="label" className="mb-1 block">Notes</Typography>
                    <textarea
                      rows={3}
                      className="w-full rounded border border-slate-300 px-3 py-2 text-sm placeholder-slate-400 focus:border-accent-500 focus:outline-none focus:ring-2 focus:ring-accent-500/20"
                      value={editCompanyNotes}
                      onChange={(e) => setEditCompanyNotes(e.target.value)}
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <Button variant="secondary" onClick={() => setEditing(false)}>Cancel</Button>
                    <Button loading={saving} onClick={handleSave}>Save</Button>
                  </div>
                </div>
              )}
            </Card>
          )}

          {/* Deals section (placeholder for Sprint 7) */}
          <Card className="mt-4 p-6">
            <Typography variant="h4" className="mb-3">{t('sections.deals')}</Typography>
            <Typography variant="bodySm" className="text-slate-400">
              {t('noDeals')}
            </Typography>
          </Card>

          {/* Activity section (placeholder for future sprints) */}
          <Card className="mt-4 p-6">
            <Typography variant="h4" className="mb-3">{t('sections.activity')}</Typography>
            <Typography variant="bodySm" className="text-slate-400">
              {t('noActivity')}
            </Typography>
          </Card>
        </div>

        {/* Sidebar */}
        <div className="space-y-4">
          {/* Contact info */}
          <Card className="p-4">
            <Typography variant="h5" className="mb-3">
              {isContact ? t('sections.info') : t('sections.companyInfo')}
            </Typography>
            <dl className="space-y-2">
              {isContact ? (
                <>
                  <div>
                    <Typography variant="caption" as="dt">{t('fields.email') ?? 'Email'}</Typography>
                    <dd>
                      <a href={`mailto:${entity.email}`} className="hover:underline">
                        <Typography variant="bodySm" as="span" className="font-medium text-accent-600">
                          {entity.email}
                        </Typography>
                      </a>
                    </dd>
                  </div>
                  {entity.phone && (
                    <div>
                      <Typography variant="caption" as="dt">{t('fields.phone') ?? 'Phone'}</Typography>
                      <Typography variant="bodySm" as="dd" className="font-medium">{entity.phone}</Typography>
                    </div>
                  )}
                  {entity.title && (
                    <div>
                      <Typography variant="caption" as="dt">{t('fields.title') ?? 'Title'}</Typography>
                      <Typography variant="bodySm" as="dd" className="font-medium">{entity.title}</Typography>
                    </div>
                  )}
                  {entity.companyName && (
                    <div>
                      <Typography variant="caption" as="dt">{t('fields.company') ?? 'Company'}</Typography>
                      <Typography variant="bodySm" as="dd" className="font-medium">{entity.companyName}</Typography>
                    </div>
                  )}
                </>
              ) : (
                <>
                  {entity.domain && (
                    <div>
                      <Typography variant="caption" as="dt">{t('fields.domain') ?? 'Domain'}</Typography>
                      <Typography variant="bodySm" as="dd" className="font-medium">{entity.domain}</Typography>
                    </div>
                  )}
                  {entity.website && (
                    <div>
                      <Typography variant="caption" as="dt">{t('fields.website') ?? 'Website'}</Typography>
                      <dd>
                        <a
                          href={entity.website}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="hover:underline"
                        >
                          <Typography variant="bodySm" as="span" className="font-medium text-accent-600">
                            {entity.website}
                          </Typography>
                        </a>
                      </dd>
                    </div>
                  )}
                  {entity.industry && (
                    <div>
                      <Typography variant="caption" as="dt">{t('fields.industry') ?? 'Industry'}</Typography>
                      <Typography variant="bodySm" as="dd" className="font-medium">{entity.industry}</Typography>
                    </div>
                  )}
                  <div>
                    <Typography variant="caption" as="dt">{t('fields.people') ?? 'People'}</Typography>
                    <Typography variant="bodySm" as="dd" className="font-medium">{entity.peopleCount}</Typography>
                  </div>
                </>
              )}
              <div className="border-t border-slate-100 pt-2">
                <Typography variant="caption" as="dt">{t('source')}</Typography>
                <Typography variant="bodySm" as="dd" className="font-medium capitalize">
                  {(isContact ? entity.source : entity.source).replace(/_/g, ' ')}
                </Typography>
              </div>
              <div>
                <Typography variant="caption" as="dt">{t('created')}</Typography>
                <Typography variant="bodySm" as="dd" className="font-medium">
                  {new Date(entity.createdAt).toLocaleDateString()}
                </Typography>
              </div>
              <div>
                <Typography variant="caption" as="dt">{t('updated')}</Typography>
                <Typography variant="bodySm" as="dd" className="font-medium">
                  {new Date(entity.updatedAt).toLocaleDateString()}
                </Typography>
              </div>
            </dl>
          </Card>

          {/* Tags */}
          <Card className="p-4">
            <Typography variant="h5" className="mb-3">{t('sections.tags')}</Typography>
            {entity.tags.length > 0 ? (
              <div className="flex flex-wrap gap-1">
                {entity.tags.map((tag) => (
                  <Typography
                    key={tag}
                    variant="bodyXs"
                    as="span"
                    className="inline-block rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-600"
                  >
                    {tag}
                  </Typography>
                ))}
              </div>
            ) : (
              <Typography variant="bodySm" className="text-slate-400">
                {t('noTags')}
              </Typography>
            )}
          </Card>

          {/* Notes */}
          <Card className="p-4">
            <Typography variant="h5" className="mb-3">{t('sections.notes')}</Typography>
            {(isContact ? entity.notes : entity.notes) ? (
              <Typography variant="bodySm" className="whitespace-pre-wrap text-slate-600">
                {isContact ? entity.notes : entity.notes}
              </Typography>
            ) : (
              <Typography variant="bodySm" className="text-slate-400">
                {t('noNotes')}
              </Typography>
            )}
          </Card>
        </div>
      </div>
    </section>
  );
}
