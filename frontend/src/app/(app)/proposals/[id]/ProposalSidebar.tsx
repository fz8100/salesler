'use client';

import { useTranslations } from 'next-intl';
import Typography from '@/components/Typography';
import { cn } from '@/lib/cn';
import type { ProposalSection } from './proposalEditor.types';

interface ProposalSidebarProps {
  sections: ProposalSection[];
  activeSectionId: string | null;
  onSelectSection: (id: string) => void;
}

export default function ProposalSidebar({ sections, activeSectionId, onSelectSection }: ProposalSidebarProps) {
  const t = useTranslations('proposals');

  return (
    <aside className="hidden w-48 flex-shrink-0 overflow-y-auto border-r border-neutral-200 bg-white p-3 md:block">
      <Typography variant="overline" className="mb-3 px-2">
        {t('editor.sections')}
      </Typography>
      <nav className="space-y-0.5">
        {sections.map((section) => (
          <button
            key={section.id}
            onClick={() => onSelectSection(section.id)}
            className={cn(
              'w-full rounded-xl px-2 py-2 text-left text-sm font-medium transition-all duration-200',
              activeSectionId === section.id
                ? 'bg-primary-50 text-primary-700'
                : 'text-neutral-600 hover:bg-neutral-50 hover:text-neutral-900',
            )}
          >
            <span className="block truncate">{section.title}</span>
            <span className="text-xs font-normal text-neutral-400 capitalize">{section.type.replace(/_/g, ' ')}</span>
          </button>
        ))}
      </nav>
    </aside>
  );
}
