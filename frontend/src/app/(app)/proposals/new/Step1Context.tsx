'use client';

import { useState, useEffect, useRef } from 'react';
import { Search, Sparkles } from 'lucide-react';
import { useLazyListContactsQuery } from '@/store/api/contactsApi';
import { useSuggestProposalTitleMutation } from '@/store/api/proposalsApi';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Input from '@/components/Input';
import UpgradeModal from '@/components/UpgradeModal';
import { useAppSelector } from '@/store/hooks';
import { cn } from '@/lib/cn';
import type { WizardState, ContactResult } from './newProposal.types';

interface Step1Props {
  state: WizardState;
  onChange: (patch: Partial<WizardState>) => void;
  onContinue: () => void;
  t: (key: string) => string;
}

export default function Step1Context({ state, onChange, onContinue, t }: Step1Props) {
  const [contactSearch, setContactSearch] = useState(state.contactName);
  const [contactResults, setContactResults] = useState<ContactResult[]>([]);
  const [contactDropOpen, setContactDropOpen] = useState(false);
  const [suggestingTitle, setSuggestingTitle] = useState(false);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const contactDebounce = useRef<ReturnType<typeof setTimeout>>(null);
  const contactRef = useRef<HTMLDivElement>(null);
  const userTier = useAppSelector((s) => s.auth.user?.tier);

  const [triggerContactSearch] = useLazyListContactsQuery();
  const [suggestProposalTitle] = useSuggestProposalTitleMutation();

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (contactRef.current && !contactRef.current.contains(e.target as Node)) {
        setContactDropOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const handleContactSearch = (value: string) => {
    setContactSearch(value);
    onChange({ contactName: value, contactId: '', contactEmail: '' });
    if (contactDebounce.current) clearTimeout(contactDebounce.current);
    if (!value.trim()) {
      setContactResults([]);
      setContactDropOpen(false);
      return;
    }
    contactDebounce.current = setTimeout(async () => {
      try {
        const res = await triggerContactSearch({ q: value, limit: 5 }).unwrap();
        const results: ContactResult[] = (res.contacts ?? []).map((c) => ({
          contactId: c.contactId,
          name: c.displayName,
          email: c.email,
        }));
        setContactResults(results);
        setContactDropOpen(results.length > 0);
      } catch {
        // ignore
      }
    }, 250);
  };

  const selectContact = (c: ContactResult) => {
    onChange({ contactId: c.contactId, contactName: c.name, contactEmail: c.email });
    setContactSearch(c.name);
    setContactDropOpen(false);
  };

  const handleSuggestTitle = async () => {
    if (!state.contactName && !state.template) return;
    if (userTier === 'free') {
      setShowUpgradeModal(true);
      return;
    }
    setSuggestingTitle(true);
    try {
      const res = await suggestProposalTitle({
        contactName: state.contactName,
        template: state.template || undefined,
      }).unwrap();
      const firstSuggestion = res.suggestions?.[0] ?? res.titles?.[0];
      if (firstSuggestion) {
        onChange({ title: firstSuggestion });
      }
    } catch {
      // ignore
    } finally {
      setSuggestingTitle(false);
    }
  };

  const templates: { key: 'service' | 'project' | 'retainer'; labelKey: string; descKey: string }[] = [
    { key: 'service', labelKey: 'new.templates.service', descKey: 'new.templates.serviceDesc' },
    { key: 'project', labelKey: 'new.templates.project', descKey: 'new.templates.projectDesc' },
    { key: 'retainer', labelKey: 'new.templates.retainer', descKey: 'new.templates.retainerDesc' },
  ];

  const canContinue = state.title.trim().length > 0 && state.template !== '';

  return (
    <div>
      <Typography variant="h2" className="mb-6">
        {t('new.whoFor')}
      </Typography>

      <div className="mb-4" ref={contactRef}>
        <div className="relative">
          <Input
            label={t('new.contactPlaceholder')}
            placeholder={t('new.contactPlaceholder')}
            value={contactSearch}
            onChange={(e) => handleContactSearch(e.target.value)}
            onFocus={() => {
              if (contactResults.length > 0) setContactDropOpen(true);
            }}
            leftIcon={<Search className="h-4 w-4" />}
            onClear={contactSearch ? () => handleContactSearch('') : undefined}
          />
          {contactDropOpen && contactResults.length > 0 && (
            <div className="absolute left-0 right-0 top-full z-20 mt-1 rounded-xl border-2 border-neutral-200 bg-white shadow-lg animate-scale-in">
              {contactResults.map((c) => (
                <button
                  key={c.contactId}
                  className="flex w-full flex-col px-3 py-2 text-left hover:bg-neutral-50"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => selectContact(c)}
                >
                  <Typography variant="bodySm" className="font-medium">
                    {c.name}
                  </Typography>
                  <Typography variant="bodyXs" className="text-neutral-500">
                    {c.email}
                  </Typography>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="mb-4">
        <Input
          label={t('new.titleLabel')}
          placeholder={t('new.titlePlaceholder')}
          value={state.title}
          onChange={(e) => onChange({ title: e.target.value })}
          className="flex-1"
          rightIcon={
            <button
              type="button"
              onClick={handleSuggestTitle}
              disabled={suggestingTitle}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary-600 hover:text-primary-700"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Suggest
            </button>
          }
        />
      </div>

      <div className="mb-8">
        <Typography variant="label" as="label" className="mb-3 block">
          {t('new.templateLabel')}
        </Typography>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {templates.map(({ key, labelKey, descKey }) => (
            <button
              key={key}
              onClick={() => onChange({ template: key })}
              className={cn(
                'rounded-xl border-2 p-4 text-left transition-all duration-200 active:scale-95',
                state.template === key
                  ? 'border-primary-500 bg-primary-50'
                  : 'border-neutral-200 hover:border-neutral-300 hover:bg-neutral-50',
              )}
            >
              <Typography variant="h5" className={cn('mb-1', state.template === key ? 'text-primary-700' : '')}>
                {t(labelKey)}
              </Typography>
              <Typography variant="bodyXs" className="text-neutral-500">
                {t(descKey)}
              </Typography>
            </button>
          ))}
        </div>
      </div>

      <div className="flex justify-end">
        <Button onClick={onContinue} disabled={!canContinue}>
          {t('new.continue')}
        </Button>
      </div>
      <UpgradeModal open={showUpgradeModal} onClose={() => setShowUpgradeModal(false)} />
    </div>
  );
}
