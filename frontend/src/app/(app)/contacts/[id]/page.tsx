'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  Mail,
  Phone,
  Briefcase,
  Building2,
  Globe,
  Users,
  Tag,
  StickyNote,
  CalendarDays,
  RefreshCw,
  Pencil,
  Trash2,
  CheckCircle,
  AlertCircle,
  DollarSign,
  FileText,
  Clock,
  Plus,
  X,
} from 'lucide-react';
import {
  useGetContactQuery,
  useGetCompanyQuery,
  useUpdateContactMutation,
  useUpdateCompanyMutation,
  useDeleteContactMutation,
  useDeleteCompanyMutation,
  useGetContactDealsQuery,
  useGetContactActivityQuery,
  useGetContactProposalsQuery,
  useUpdateContactTagsMutation,
  useAddContactNoteMutation,
} from '@/store/api/contactsApi';
import { useSetPageHeader } from '@/contexts/PageHeaderContext';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card from '@/components/Card';
import Input from '@/components/Input';
import Badge from '@/components/Badge';
import Tabs from '@/components/Tabs';

export default function ContactDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const t = useTranslations('contacts.detail');

  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState('');
  const [activeTab, setActiveTab] = useState('deals');
  const [confirmAction, setConfirmAction] = useState<string | null>(null);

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

  // H-21: Fetch both contact and company in parallel using both queries
  // (avoids sequential waterfall when first query is a 404)
  const {
    data: contactData,
    isLoading: contactLoading,
    error: contactError,
  } = useGetContactQuery(id);

  const {
    data: companyData,
    isLoading: companyLoading,
  } = useGetCompanyQuery(id);

  const contactHadError = !contactLoading && contactError != null;

  const displayName = contactData?.displayName ?? companyData?.name ?? t('title');
  useSetPageHeader({
    title: displayName,
    showBackButton: true,
    onBack: () => router.push('/contacts'),
    backLabel: t('backToContacts'),
  });

  const [updateContact] = useUpdateContactMutation();
  const [updateCompany] = useUpdateCompanyMutation();
  const [deleteContact] = useDeleteContactMutation();
  const [deleteCompany] = useDeleteCompanyMutation();
  const [updateContactTags] = useUpdateContactTagsMutation();
  const [addContactNote] = useAddContactNoteMutation();
  const [newTag, setNewTag] = useState('');
  const [addingTag, setAddingTag] = useState(false);
  const [noteInput, setNoteInput] = useState('');

  // Sub-resource queries (only fetch for contacts, not companies)
  const { data: dealsData, isLoading: dealsLoading } = useGetContactDealsQuery(id, { skip: contactHadError });
  const { data: activityData, isLoading: activityLoading } = useGetContactActivityQuery({ id }, { skip: contactHadError });
  const { data: proposalsData, isLoading: proposalsLoading } = useGetContactProposalsQuery(id, { skip: contactHadError });

  const loading = contactLoading || companyLoading;

  // Determine which entity we have
  const isContact = !contactHadError && contactData != null;
  const isCompany = contactHadError && companyData != null;
  const notFound = !loading && !isContact && !isCompany;

  const startEditing = () => {
    if (isContact && contactData) {
      setEditFirstName(contactData.firstName);
      setEditLastName(contactData.lastName);
      setEditEmail(contactData.email);
      setEditPhone(contactData.phone ?? '');
      setEditTitle(contactData.title ?? '');
      setEditCompanyName(contactData.companyName ?? '');
      setEditNotes(contactData.notes ?? '');
    } else if (isCompany && companyData) {
      setEditName(companyData.name);
      setEditDomain(companyData.domain ?? '');
      setEditWebsite(companyData.website ?? '');
      setEditIndustry(companyData.industry ?? '');
      setEditCompanyNotes(companyData.notes ?? '');
    }
    setEditing(true);
  };

  const handleSave = async () => {
    setSaving(true);
    setSaveSuccess('');
    setError('');
    try {
      if (isContact) {
        await updateContact({
          id,
          body: {
            firstName: editFirstName,
            lastName: editLastName,
            email: editEmail,
            phone: editPhone || undefined,
            title: editTitle || undefined,
            companyName: editCompanyName || undefined,
            notes: editNotes || undefined,
          },
        }).unwrap();
      } else {
        await updateCompany({
          id,
          body: {
            name: editName,
            domain: editDomain || undefined,
            website: editWebsite || undefined,
            industry: editIndustry || undefined,
            notes: editCompanyNotes || undefined,
          },
        }).unwrap();
      }
      setEditing(false);
      setSaveSuccess(t('saveSuccess'));
      setTimeout(() => setSaveSuccess(''), 3000);
    } catch {
      setError(t('errors.generic'));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteClick = () => {
    setConfirmAction('delete');
  };

  const handleDeleteConfirm = async () => {
    setConfirmAction(null);
    try {
      if (isContact) {
        await deleteContact(id).unwrap();
      } else {
        await deleteCompany(id).unwrap();
      }
      router.push('/contacts');
    } catch {
      setError(t('errors.generic'));
    }
  };

  if (loading) {
    return (
      <section className="p-6">
        <div className="h-6 w-32 animate-shimmer rounded" />
        <div className="mt-6 h-48 animate-shimmer rounded-xl" />
        <div className="mt-4 h-32 animate-shimmer rounded-xl" />
      </section>
    );
  }

  if (notFound) {
    return (
      <section className="p-6">
        <Card padding="lg" className="rounded-xl text-center">
          <AlertCircle className="mx-auto mb-3 h-10 w-10 text-slate-300" />
          <Typography variant="h3" className="text-slate-400">{t('errors.notFound')}</Typography>
        </Card>
      </section>
    );
  }

  const entity = isContact ? contactData! : companyData!;

  const detailTabs = [
    { label: t('sections.deals'), value: 'deals' },
    { label: t('sections.activity'), value: 'activity' },
    { label: t('sections.proposals'), value: 'proposals' },
  ];

  return (
    <section className="p-6">
      {saveSuccess && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3">
          <CheckCircle className="h-4 w-4 shrink-0 text-emerald-500" />
          <Typography variant="bodySm" className="text-emerald-600">{saveSuccess}</Typography>
        </div>
      )}
      {error && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3">
          <AlertCircle className="h-4 w-4 shrink-0 text-red-500" />
          <Typography variant="bodySm" className="text-red-600">{error}</Typography>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Main content */}
        <div className="lg:col-span-2">
          {/* Header card */}
          <Card padding="lg" className="rounded-xl">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-4">
                <div
                  className={`flex h-14 w-14 items-center justify-center rounded-full text-lg font-semibold shadow-sm transition-all duration-200 ${
                    isContact
                      ? 'bg-gradient-to-br from-accent-400 to-accent-600 text-white'
                      : 'bg-gradient-to-br from-blue-400 to-blue-600 text-white'
                  }`}
                >
                  {isContact
                    ? `${((contactData!.firstName[0]) ?? '').toUpperCase()}${((contactData!.lastName?.[0]) ?? '').toUpperCase()}`
                    : (companyData!.name[0] ?? '').toUpperCase()}
                </div>
                <div>
                  <Typography variant="h2">
                    {isContact ? contactData!.displayName : companyData!.name}
                  </Typography>
                  {isContact && contactData!.title && (
                    <Typography variant="bodySm" className="text-slate-500">
                      {contactData!.title}
                    </Typography>
                  )}
                  {isContact && contactData!.companyName && (
                    <Typography variant="bodySm" className="text-slate-500">
                      {contactData!.companyName}
                    </Typography>
                  )}
                  {!isContact && companyData!.industry && (
                    <Badge variant="info" size="md" className="mt-1">
                      {companyData!.industry}
                    </Badge>
                  )}
                </div>
              </div>
              <div className="flex gap-2">
                {!editing && (
                  <>
                    <Button
                      variant="secondary"
                      size="sm"
                      iconLeft={<Pencil className="h-3.5 w-3.5" />}
                      onClick={startEditing}
                    >
                      {t('editButton')}
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      iconLeft={<Trash2 className="h-3.5 w-3.5" />}
                      onClick={handleDeleteClick}
                    >
                      {isContact ? t('deleteButton') : t('deleteCompanyButton')}
                    </Button>
                  </>
                )}
              </div>
            </div>
          </Card>

          {/* L-13: Inline delete confirmation */}
          {confirmAction === 'delete' && (
            <div className="mt-3 flex items-center gap-3 rounded-xl border-2 border-red-200 bg-red-50 p-3">
              <Typography variant="bodySm" className="text-red-700">
                {isContact ? t('confirmDelete') : t('confirmDeleteCompany')}
              </Typography>
              <div className="ml-auto flex gap-2">
                <Button variant="secondary" size="sm" onClick={() => setConfirmAction(null)}>
                  {t('form.cancel')}
                </Button>
                <Button variant="danger" size="sm" onClick={handleDeleteConfirm}>
                  {t('confirmYes')}
                </Button>
              </div>
            </div>
          )}

          {/* Edit form */}
          {editing && (
            <Card padding="lg" className="mt-4 rounded-xl">
              {isContact ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <Input
                      label={t('fields.firstName')}
                      value={editFirstName}
                      onChange={(e) => setEditFirstName(e.target.value)}
                    />
                    <Input
                      label={t('fields.lastName')}
                      value={editLastName}
                      onChange={(e) => setEditLastName(e.target.value)}
                    />
                  </div>
                  <Input
                    label={t('fields.email')}
                    type="email"
                    leftIcon={<Mail className="h-4 w-4" />}
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                  />
                  <Input
                    label={t('fields.title')}
                    leftIcon={<Briefcase className="h-4 w-4" />}
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                  />
                  <Input
                    label={t('fields.phone')}
                    type="tel"
                    leftIcon={<Phone className="h-4 w-4" />}
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                  />
                  <Input
                    label={t('fields.company')}
                    leftIcon={<Building2 className="h-4 w-4" />}
                    value={editCompanyName}
                    onChange={(e) => setEditCompanyName(e.target.value)}
                  />
                  <div>
                    <Typography variant="label" as="label" className="mb-1.5 block">
                      {t('fields.notes')}
                    </Typography>
                    <textarea
                      rows={3}
                      className="w-full rounded-lg border-2 border-slate-300 px-3 py-2 text-sm placeholder-slate-400 transition-all duration-200 hover:border-accent-400 focus:border-accent-500 focus:outline-none focus:ring-2 focus:ring-accent-500/20 focus:ring-offset-2"
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <Button variant="secondary" onClick={() => setEditing(false)}>{t('form.cancel')}</Button>
                    <Button loading={saving} onClick={handleSave}>{t('form.save')}</Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <Input
                    label={t('fields.companyName')}
                    leftIcon={<Building2 className="h-4 w-4" />}
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                  />
                  <Input
                    label={t('fields.domain')}
                    leftIcon={<Globe className="h-4 w-4" />}
                    value={editDomain}
                    onChange={(e) => setEditDomain(e.target.value)}
                  />
                  <Input
                    label={t('fields.website')}
                    type="url"
                    leftIcon={<Globe className="h-4 w-4" />}
                    value={editWebsite}
                    onChange={(e) => setEditWebsite(e.target.value)}
                  />
                  <Input
                    label={t('fields.industry')}
                    value={editIndustry}
                    onChange={(e) => setEditIndustry(e.target.value)}
                  />
                  <div>
                    <Typography variant="label" as="label" className="mb-1.5 block">
                      {t('fields.notes')}
                    </Typography>
                    <textarea
                      rows={3}
                      className="w-full rounded-lg border-2 border-slate-300 px-3 py-2 text-sm placeholder-slate-400 transition-all duration-200 hover:border-accent-400 focus:border-accent-500 focus:outline-none focus:ring-2 focus:ring-accent-500/20 focus:ring-offset-2"
                      value={editCompanyNotes}
                      onChange={(e) => setEditCompanyNotes(e.target.value)}
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <Button variant="secondary" onClick={() => setEditing(false)}>{t('form.cancel')}</Button>
                    <Button loading={saving} onClick={handleSave}>{t('form.save')}</Button>
                  </div>
                </div>
              )}
            </Card>
          )}

          {/* Tabs for Deals / Activity */}
          <div className="mt-4">
            <Tabs
              tabs={detailTabs}
              value={activeTab}
              onChange={setActiveTab}
              variant="underline"
            />
          </div>

          {activeTab === 'deals' && (
            <Card padding="lg" className="mt-4 rounded-xl">
              {dealsLoading ? (
                <div className="space-y-3">
                  <div className="h-12 animate-shimmer rounded-lg" />
                  <div className="h-12 animate-shimmer rounded-lg" />
                </div>
              ) : dealsData?.deals && dealsData.deals.length > 0 ? (
                <div className="space-y-2">
                  {dealsData.deals.map((deal) => (
                    <button
                      key={deal.dealId}
                      onClick={() => router.push(`/deals/${deal.dealId}`)}
                      className="flex w-full items-center justify-between rounded-lg border border-slate-100 p-3 text-left transition-all duration-200 hover:border-accent-200 hover:bg-accent-50/50"
                    >
                      <div className="min-w-0 flex-1">
                        <Typography variant="bodySm" className="font-medium">{deal.name}</Typography>
                        <div className="mt-0.5 flex items-center gap-2">
                          <Badge
                            variant={deal.status === 'won' ? 'success' : deal.status === 'lost' ? 'danger' : 'info'}
                            size="sm"
                          >
                            {deal.stageName || deal.stage}
                          </Badge>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 text-slate-600">
                        <DollarSign className="h-3.5 w-3.5" />
                        <Typography variant="bodySm" className="font-semibold">
                          {deal.value?.toLocaleString() ?? '0'}
                        </Typography>
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <Typography variant="bodySm" className="text-slate-400">
                  {t('noDeals')}
                </Typography>
              )}
            </Card>
          )}

          {activeTab === 'activity' && (
            <Card padding="lg" className="mt-4 rounded-xl">
              {activityLoading ? (
                <div className="space-y-3">
                  <div className="h-10 animate-shimmer rounded-lg" />
                  <div className="h-10 animate-shimmer rounded-lg" />
                  <div className="h-10 animate-shimmer rounded-lg" />
                </div>
              ) : activityData?.activities && activityData.activities.length > 0 ? (
                <div className="space-y-3">
                  {activityData.activities.map((activity) => (
                    <div
                      key={activity.activityId}
                      className="flex items-start gap-3 rounded-lg border border-slate-100 p-3"
                    >
                      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100">
                        <Clock className="h-3.5 w-3.5 text-slate-500" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <Badge variant="default" size="sm">{activity.type.replace(/_/g, ' ')}</Badge>
                          {activity.userName && (
                            <Typography variant="caption" className="text-slate-400">{activity.userName}</Typography>
                          )}
                        </div>
                        {activity.body && (
                          <Typography variant="bodySm" className="mt-1 text-slate-600">{activity.body}</Typography>
                        )}
                        <Typography variant="caption" className="mt-1 text-slate-400">
                          {new Date(activity.createdAt).toLocaleString()}
                        </Typography>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <Typography variant="bodySm" className="text-slate-400">
                  {t('noActivity')}
                </Typography>
              )}
            </Card>
          )}

          {activeTab === 'proposals' && (
            <Card padding="lg" className="mt-4 rounded-xl">
              {proposalsLoading ? (
                <div className="space-y-3">
                  <div className="h-12 animate-shimmer rounded-lg" />
                  <div className="h-12 animate-shimmer rounded-lg" />
                </div>
              ) : proposalsData?.proposals && proposalsData.proposals.length > 0 ? (
                <div className="space-y-2">
                  {proposalsData.proposals.map((proposal) => (
                    <button
                      key={proposal.proposalId}
                      onClick={() => router.push(`/proposals/${proposal.proposalId}`)}
                      className="flex w-full items-center justify-between rounded-lg border border-slate-100 p-3 text-left transition-all duration-200 hover:border-accent-200 hover:bg-accent-50/50"
                    >
                      <div className="flex items-center gap-3">
                        <FileText className="h-4 w-4 shrink-0 text-slate-400" />
                        <div>
                          <Typography variant="bodySm" className="font-medium">{proposal.title}</Typography>
                          {proposal.dealName && (
                            <Typography variant="caption" className="text-slate-400">{proposal.dealName}</Typography>
                          )}
                        </div>
                      </div>
                      <Badge
                        variant={
                          proposal.status === 'accepted' ? 'success'
                            : proposal.status === 'declined' ? 'danger'
                            : proposal.status === 'sent' || proposal.status === 'viewed' ? 'warning'
                            : 'default'
                        }
                        size="sm"
                      >
                        {proposal.status}
                      </Badge>
                    </button>
                  ))}
                </div>
              ) : (
                <Typography variant="bodySm" className="text-slate-400">
                  {t('noProposals')}
                </Typography>
              )}
            </Card>
          )}
        </div>

        {/* Sidebar */}
        <div className="space-y-4">
          {/* Contact info */}
          <Card padding="md" className="rounded-xl">
            <Typography variant="h5" className="mb-3">
              {isContact ? t('sections.info') : t('sections.companyInfo')}
            </Typography>
            <dl className="space-y-3">
              {isContact ? (
                <>
                  <div className="flex items-start gap-2">
                    <Mail className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                    <div className="min-w-0">
                      <Typography variant="caption" as="dt">{t('fields.email')}</Typography>
                      <dd>
                        <a href={`mailto:${contactData!.email}`} className="transition-all duration-200 hover:underline">
                          <Typography variant="bodySm" as="span" className="font-medium text-accent-600">
                            {contactData!.email}
                          </Typography>
                        </a>
                      </dd>
                    </div>
                  </div>
                  {contactData!.phone && (
                    <div className="flex items-start gap-2">
                      <Phone className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                      <div>
                        <Typography variant="caption" as="dt">{t('fields.phone')}</Typography>
                        <Typography variant="bodySm" as="dd" className="font-medium">{contactData!.phone}</Typography>
                      </div>
                    </div>
                  )}
                  {contactData!.title && (
                    <div className="flex items-start gap-2">
                      <Briefcase className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                      <div>
                        <Typography variant="caption" as="dt">{t('fields.title')}</Typography>
                        <Typography variant="bodySm" as="dd" className="font-medium">{contactData!.title}</Typography>
                      </div>
                    </div>
                  )}
                  {contactData!.companyName && (
                    <div className="flex items-start gap-2">
                      <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                      <div>
                        <Typography variant="caption" as="dt">{t('fields.company')}</Typography>
                        <Typography variant="bodySm" as="dd" className="font-medium">{contactData!.companyName}</Typography>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <>
                  {companyData!.domain && (
                    <div className="flex items-start gap-2">
                      <Globe className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                      <div>
                        <Typography variant="caption" as="dt">{t('fields.domain')}</Typography>
                        <Typography variant="bodySm" as="dd" className="font-medium">{companyData!.domain}</Typography>
                      </div>
                    </div>
                  )}
                  {companyData!.website && (
                    <div className="flex items-start gap-2">
                      <Globe className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                      <div>
                        <Typography variant="caption" as="dt">{t('fields.website')}</Typography>
                        <dd>
                          <a
                            href={companyData!.website}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="transition-all duration-200 hover:underline"
                          >
                            <Typography variant="bodySm" as="span" className="font-medium text-accent-600">
                              {companyData!.website}
                            </Typography>
                          </a>
                        </dd>
                      </div>
                    </div>
                  )}
                  {companyData!.industry && (
                    <div className="flex items-start gap-2">
                      <Briefcase className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                      <div>
                        <Typography variant="caption" as="dt">{t('fields.industry')}</Typography>
                        <Typography variant="bodySm" as="dd" className="font-medium">{companyData!.industry}</Typography>
                      </div>
                    </div>
                  )}
                  <div className="flex items-start gap-2">
                    <Users className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                    <div>
                      <Typography variant="caption" as="dt">{t('fields.people')}</Typography>
                      <Typography variant="bodySm" as="dd" className="font-medium">{companyData!.peopleCount}</Typography>
                    </div>
                  </div>
                </>
              )}
              <div className="border-t border-slate-100 pt-3">
                <div className="flex items-start gap-2">
                  <Tag className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  <div>
                    <Typography variant="caption" as="dt">{t('source')}</Typography>
                    <dd>
                      <Badge variant="primary" size="sm">
                        {(isContact
                          ? (contactData as unknown as { source: string }).source
                          : (companyData as unknown as { source: string }).source
                        ).replace(/_/g, ' ')}
                      </Badge>
                    </dd>
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div>
                  <Typography variant="caption" as="dt">{t('created')}</Typography>
                  <Typography variant="bodySm" as="dd" className="font-medium">
                    {new Date(entity.createdAt).toLocaleDateString()}
                  </Typography>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <RefreshCw className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div>
                  <Typography variant="caption" as="dt">{t('updated')}</Typography>
                  <Typography variant="bodySm" as="dd" className="font-medium">
                    {new Date((entity as unknown as { updatedAt: string }).updatedAt ?? entity.createdAt).toLocaleDateString()}
                  </Typography>
                </div>
              </div>
            </dl>
          </Card>

          {/* Tags */}
          <Card padding="md" className="rounded-xl">
            <Typography variant="h5" className="mb-3">{t('sections.tags')}</Typography>
            <div className="flex flex-wrap gap-1.5">
              {entity.tags.map((tag) => (
                <Badge key={tag} variant="default" size="md" className="group/tag">
                  <span className="flex items-center gap-1">
                    {tag}
                    {isContact && (
                      <button
                        type="button"
                        className="ml-0.5 hidden rounded-full p-0.5 text-slate-400 transition-colors hover:bg-slate-200 hover:text-slate-600 group-hover/tag:inline-flex"
                        onClick={async () => {
                          const updated = entity.tags.filter((t2) => t2 !== tag);
                          await updateContactTags({ id, tags: updated });
                        }}
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    )}
                  </span>
                </Badge>
              ))}
            </div>
            {entity.tags.length === 0 && (
              <Typography variant="bodySm" className="text-slate-400">
                {t('noTags')}
              </Typography>
            )}
            {isContact && (
              <div className="mt-2 flex items-center gap-1.5">
                {addingTag ? (
                  <form
                    className="flex items-center gap-1.5"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const trimmed = newTag.trim();
                      if (!trimmed || entity.tags.includes(trimmed)) return;
                      await updateContactTags({ id, tags: [...entity.tags, trimmed] });
                      setNewTag('');
                      setAddingTag(false);
                    }}
                  >
                    <input
                      autoFocus
                      className="w-24 rounded border border-slate-300 px-2 py-1 text-xs focus:border-accent-500 focus:outline-none"
                      value={newTag}
                      onChange={(e) => setNewTag(e.target.value)}
                      onBlur={() => { if (!newTag.trim()) setAddingTag(false); }}
                      placeholder="Tag name"
                    />
                    <Button type="submit" size="sm" variant="secondary">Add</Button>
                  </form>
                ) : (
                  <button
                    type="button"
                    className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700"
                    onClick={() => setAddingTag(true)}
                  >
                    <Plus className="h-3 w-3" />
                    Add tag
                  </button>
                )}
              </div>
            )}
          </Card>

          {/* Notes */}
          <Card padding="md" className="rounded-xl">
            <div className="mb-3 flex items-center gap-2">
              <StickyNote className="h-4 w-4 text-slate-400" />
              <Typography variant="h5">{t('sections.notes')}</Typography>
            </div>
            {entity.notes ? (
              <Typography variant="bodySm" className="whitespace-pre-wrap text-slate-600">
                {entity.notes}
              </Typography>
            ) : (
              <Typography variant="bodySm" className="text-slate-400">
                {t('noNotes')}
              </Typography>
            )}
            {isContact && (
              <form
                className="mt-3 flex gap-2"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const trimmed = noteInput.trim();
                  if (!trimmed) return;
                  await addContactNote({ id, content: trimmed });
                  setNoteInput('');
                }}
              >
                <input
                  className="flex-1 rounded border border-slate-300 px-2 py-1.5 text-xs placeholder-slate-400 focus:border-accent-500 focus:outline-none"
                  placeholder="Add a note..."
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                />
                <Button type="submit" size="sm" variant="secondary" disabled={!noteInput.trim()}>
                  Add
                </Button>
              </form>
            )}
          </Card>
        </div>
      </div>
    </section>
  );
}
