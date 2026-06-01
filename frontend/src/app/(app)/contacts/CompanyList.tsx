'use client';

import { useRouter } from 'next/navigation';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card from '@/components/Card';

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
}

export default function CompanyList({
  companies,
  cursor,
  loadingMore,
  onLoadMore,
  columns,
  loadMoreLabel,
}: CompanyListProps) {
  const router = useRouter();

  const handleClick = (companyId: string) => {
    router.push(`/contacts/${companyId}`);
  };

  return (
    <Card className="overflow-hidden">
      {/* Desktop table (hidden on mobile) */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50">
              <th className="px-4 py-3"><Typography variant="label">{columns.name}</Typography></th>
              <th className="px-4 py-3"><Typography variant="label">{columns.domain}</Typography></th>
              <th className="px-4 py-3"><Typography variant="label">{columns.industry}</Typography></th>
              <th className="hidden px-4 py-3 lg:table-cell"><Typography variant="label">{columns.people}</Typography></th>
              <th className="hidden px-4 py-3 lg:table-cell"><Typography variant="label">{columns.tags}</Typography></th>
              <th className="hidden px-4 py-3 xl:table-cell"><Typography variant="label">{columns.added}</Typography></th>
            </tr>
          </thead>
          <tbody>
            {companies.map((company) => (
              <tr
                key={company.companyId}
                className="cursor-pointer border-b border-slate-50 transition-colors hover:bg-slate-50"
                onClick={() => handleClick(company.companyId)}
              >
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-accent-100 text-xs font-medium text-accent-700">
                      {(company.name[0] ?? '').toUpperCase()}
                    </div>
                    <Typography variant="bodySm" as="span" className="font-medium">{company.name}</Typography>
                  </div>
                </td>
                <td className="px-4 py-3"><Typography variant="bodySm" className="text-slate-600">{company.domain || '-'}</Typography></td>
                <td className="px-4 py-3">
                  <Typography variant="bodySm" className="text-slate-600">{company.industry || '-'}</Typography>
                </td>
                <td className="hidden px-4 py-3 lg:table-cell">
                  <Typography variant="bodySm" className="text-slate-500">{company.peopleCount}</Typography>
                </td>
                <td className="hidden px-4 py-3 lg:table-cell">
                  <div className="flex flex-wrap gap-1">
                    {company.tags.slice(0, 3).map((tag) => (
                      <Typography key={tag} variant="bodyXs" as="span" className="inline-block rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">
                        {tag}
                      </Typography>
                    ))}
                  </div>
                </td>
                <td className="hidden px-4 py-3 xl:table-cell">
                  <Typography variant="bodySm" className="text-slate-500">{new Date(company.createdAt).toLocaleDateString()}</Typography>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile card list (visible on mobile only) */}
      <ul className="divide-y divide-slate-100 md:hidden">
        {companies.map((company) => (
          <li key={company.companyId}>
            <button
              type="button"
              className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50"
              onClick={() => handleClick(company.companyId)}
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-100 text-sm font-medium text-accent-700">
                {(company.name[0] ?? '').toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <Typography variant="bodySm" className="font-medium" truncate>
                  {company.name}
                </Typography>
                {company.domain ? (
                  <Typography variant="bodyXs" className="text-slate-500" truncate>
                    {company.domain}
                  </Typography>
                ) : null}
                {company.industry ? (
                  <Typography variant="bodyXs" className="text-slate-400" truncate>
                    {company.industry}
                  </Typography>
                ) : null}
              </div>
              <Typography variant="bodyXs" as="span" className="shrink-0 text-slate-400">
                {company.peopleCount}
              </Typography>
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
