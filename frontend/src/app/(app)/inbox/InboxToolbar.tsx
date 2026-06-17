'use client';

import Input from '@/components/Input';
import Tabs from '@/components/Tabs';
import { Search } from 'lucide-react';

type Filter = 'all' | 'unread' | 'linked' | 'unlinked' | 'sales';

interface InboxToolbarProps {
  filterTabs: Array<{ label: string; value: string; badge?: string }>;
  filter: Filter;
  onFilterChange: (filter: Filter) => void;
  search: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder: string;
}

export default function InboxToolbar({
  filterTabs,
  filter,
  onFilterChange,
  search,
  onSearchChange,
  searchPlaceholder,
}: InboxToolbarProps) {
  return (
    <div className="space-y-3 border-b border-slate-200 p-3">
      <Tabs
        tabs={filterTabs}
        value={filter}
        onChange={(v) => onFilterChange(v as Filter)}
        variant="pills"
      />
      <Input
        placeholder={searchPlaceholder}
        value={search}
        onChange={(e) => onSearchChange(e.target.value)}
        leftIcon={<Search className="h-4 w-4" />}
        onClear={search ? () => onSearchChange('') : undefined}
      />
    </div>
  );
}
