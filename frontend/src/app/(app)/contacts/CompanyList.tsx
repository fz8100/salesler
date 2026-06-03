'use client';

import { useRouter } from 'next/navigation';
import { Building2, Users } from 'lucide-react';
import Badge from '@/components/Badge';
import Button from '@/components/Button';
import Table, { type Column } from '@/components/Table';
import EmptyState from '@/components/EmptyState';

interface Company {
  companyId: string;
  name: string;
  domain?: string;
  website?: string;
  industry?: string;
  peopleCount: number;
  tags: string[];
  createdAt: string;
}

interface CompanyListProps {
  companies: Company[];
  cursor?: string;
  loadingMore: boolean;
  onLoadMore: () => void;
  columns: {
    name: string;
    domain: string;
    industry: string;
    people: string;
    tags: string;
    added: string;
  };
  loadMoreLabel: string;
  emptyTitle?: string;
  emptyDescription?: string;
}

function CompanyAvatar({ name }: { name: string }) {
  const initial = (name[0] ?? '').toUpperCase();
  return (
    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-blue-400 to-blue-600 text-xs font-semibold text-white shadow-sm transition-all duration-200">
      {initial}
    </div>
  );
}

export default function CompanyList({
  companies,
  cursor,
  loadingMore,
  onLoadMore,
  columns: colLabels,
  loadMoreLabel,
  emptyTitle,
  emptyDescription,
}: CompanyListProps) {
  const router = useRouter();

  const handleClick = (companyId: string) => {
    router.push(`/contacts/${companyId}`);
  };

  const tableColumns: Column<Company>[] = [
    {
      header: colLabels.name,
      accessor: 'name',
      sortable: true,
      render: (row) => (
        <button
          type="button"
          className="flex items-center gap-3 transition-all duration-200 hover:opacity-80"
          onClick={() => handleClick(row.companyId)}
        >
          <CompanyAvatar name={row.name} />
          <span className="text-sm font-medium text-slate-900">{row.name}</span>
        </button>
      ),
    },
    {
      header: colLabels.domain,
      accessor: 'domain',
      sortable: true,
      render: (row) => (
        <span className="text-sm text-slate-600">{row.domain || '-'}</span>
      ),
    },
    {
      header: colLabels.industry,
      accessor: 'industry',
      sortable: true,
      render: (row) =>
        row.industry ? (
          <Badge size="sm" variant="info">{row.industry}</Badge>
        ) : (
          <span className="text-sm text-slate-400">-</span>
        ),
    },
    {
      header: colLabels.people,
      accessor: 'peopleCount',
      sortable: true,
      className: 'hidden lg:table-cell',
      render: (row) => (
        <span className="inline-flex items-center gap-1 text-sm text-slate-500">
          <Users className="h-3.5 w-3.5" />
          {row.peopleCount}
        </span>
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
        <span className="text-sm text-slate-500">
          {new Date(row.createdAt).toLocaleDateString()}
        </span>
      ),
    },
  ];

  const emptyState = (
    <EmptyState
      icon={<Building2 className="h-8 w-8" />}
      title={emptyTitle ?? 'No companies found'}
      description={emptyDescription ?? 'Companies you add will appear here.'}
    />
  );

  return (
    <div>
      {/* Desktop table */}
      <div className="hidden md:block">
        <Table<Company>
          columns={tableColumns}
          data={companies}
          keyExtractor={(row) => row.companyId}
          emptyState={emptyState}
        />
      </div>

      {/* Mobile card list */}
      <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-ambient md:hidden">
        {companies.map((company) => (
          <li key={company.companyId}>
            <button
              type="button"
              className="flex w-full items-start gap-3 px-4 py-3 text-left transition-all duration-200 hover:bg-slate-50"
              onClick={() => handleClick(company.companyId)}
            >
              <CompanyAvatar name={company.name} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-900">
                  {company.name}
                </p>
                {company.domain && (
                  <p className="truncate text-xs text-slate-500">
                    {company.domain}
                  </p>
                )}
                {company.industry && (
                  <p className="truncate text-xs text-slate-400">
                    {company.industry}
                  </p>
                )}
              </div>
              <Badge size="sm" variant="default" icon={<Users className="h-3 w-3" />}>
                {company.peopleCount}
              </Badge>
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
