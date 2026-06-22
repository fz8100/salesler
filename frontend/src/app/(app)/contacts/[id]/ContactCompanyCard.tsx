'use client';

import { Globe, Briefcase, Users, Tag, CalendarDays, RefreshCw } from 'lucide-react';
import Typography from '@/components/Typography';
import Badge from '@/components/Badge';
import type { Company } from '@/store/api/contactsApi';

interface ContactCompanyCardProps {
  companyData: Company;
  t: (key: string) => string;
}

export default function ContactCompanyCard({ companyData, t }: ContactCompanyCardProps) {
  return (
    <>
      {companyData.domain && (
        <div className="flex items-start gap-2">
          <Globe className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400" />
          <div>
            <Typography variant="caption" as="dt">{t('fields.domain')}</Typography>
            <Typography variant="bodySm" as="dd" className="font-medium">{companyData.domain}</Typography>
          </div>
        </div>
      )}
      {companyData.website && (
        <div className="flex items-start gap-2">
          <Globe className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400" />
          <div>
            <Typography variant="caption" as="dt">{t('fields.website')}</Typography>
            <dd>
              <a
                href={companyData.website}
                target="_blank"
                rel="noopener noreferrer"
                className="transition-all duration-200 hover:underline"
              >
                <Typography variant="bodySm" as="span" className="font-medium text-primary-600">
                  {companyData.website}
                </Typography>
              </a>
            </dd>
          </div>
        </div>
      )}
      {companyData.industry && (
        <div className="flex items-start gap-2">
          <Briefcase className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400" />
          <div>
            <Typography variant="caption" as="dt">{t('fields.industry')}</Typography>
            <Typography variant="bodySm" as="dd" className="font-medium">{companyData.industry}</Typography>
          </div>
        </div>
      )}
      <div className="flex items-start gap-2">
        <Users className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400" />
        <div>
          <Typography variant="caption" as="dt">{t('fields.people')}</Typography>
          <Typography variant="bodySm" as="dd" className="font-medium">{companyData.peopleCount}</Typography>
        </div>
      </div>
      <div className="border-t border-neutral-100 pt-3">
        <div className="flex items-start gap-2">
          <Tag className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400" />
          <div>
            <Typography variant="caption" as="dt">{t('source')}</Typography>
            <dd>
              <Badge variant="primary" size="sm">
                {(companyData as unknown as { source: string }).source.replace(/_/g, ' ')}
              </Badge>
            </dd>
          </div>
        </div>
      </div>
      <div className="flex items-start gap-2">
        <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400" />
        <div>
          <Typography variant="caption" as="dt">{t('created')}</Typography>
          <Typography variant="bodySm" as="dd" className="font-medium">
            {new Date(companyData.createdAt).toLocaleDateString()}
          </Typography>
        </div>
      </div>
      <div className="flex items-start gap-2">
        <RefreshCw className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400" />
        <div>
          <Typography variant="caption" as="dt">{t('updated')}</Typography>
          <Typography variant="bodySm" as="dd" className="font-medium">
            {new Date((companyData as unknown as { updatedAt: string }).updatedAt ?? companyData.createdAt).toLocaleDateString()}
          </Typography>
        </div>
      </div>
    </>
  );
}
