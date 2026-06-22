'use client';

import { useState } from 'react';
import { StickyNote } from 'lucide-react';
import Typography from '@/components/Typography';
import Card from '@/components/Card';
import Button from '@/components/Button';
import type { Contact, Company } from '@/store/api/contactsApi';

interface ContactNotesSectionProps {
  entity: Contact | Company;
  isContact: boolean;
  id: string;
  addContactNote: (args: { id: string; content: string }) => { unwrap: () => Promise<unknown> };
  t: (key: string) => string;
}

export default function ContactNotesSection({ entity, isContact, id, addContactNote, t }: ContactNotesSectionProps) {
  const [noteInput, setNoteInput] = useState('');

  return (
    <Card padding="md" className="rounded-xl">
      <div className="mb-3 flex items-center gap-2">
        <StickyNote className="h-4 w-4 text-neutral-400" />
        <Typography variant="h5">{t('sections.notes')}</Typography>
      </div>
      {entity.notes ? (
        <Typography variant="bodySm" className="whitespace-pre-wrap text-neutral-600">
          {entity.notes}
        </Typography>
      ) : (
        <Typography variant="bodySm" className="text-neutral-400">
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
            className="flex-1 rounded border border-neutral-300 px-2 py-1.5 text-xs placeholder-neutral-400 focus:border-primary-500 focus:outline-none"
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
  );
}
