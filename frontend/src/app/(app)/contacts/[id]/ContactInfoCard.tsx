'use client';

import { Mail, Phone, Briefcase, Building2, Tag, CalendarDays, RefreshCw } from 'lucide-react';
import Typography from '@/components/Typography';
import Badge from '@/components/Badge';
import type { Contact } from '@/store/api/contactsApi';

interface ContactInfoCardProps {
  contactData: Contact;
  t: (key: string) => string;
}

export default function ContactInfoCard({ contactData, t }: ContactInfoCardProps) {
  return (
    <>
      <div className="flex items-start gap-2">
        <Mail className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400" />
        <div className="min-w-0">
          <Typography variant="caption" as="dt">{t('fields.email')}</Typography>
          <dd>
            <a href={`mailto:${contactData.email}`} className="transition-all duration-200 hover:underline">
              <Typography variant="bodySm" as="span" className="font-medium text-primary-600">
                {contactData.email}
              </Typography>
            </a>
          </dd>
        </div>
      </div>
      {contactData.phone && (
        <div className="flex items-start gap-2">
          <Phone className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400" />
          <div>
            <Typography variant="caption" as="dt">{t('fields.phone')}</Typography>
            <Typography variant="bodySm" as="dd" className="font-medium">{contactData.phone}</Typography>
          </div>
        </div>
      )}
      {contactData.title && (
        <div className="flex items-start gap-2">
          <Briefcase className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400" />
          <div>
            <Typography variant="caption" as="dt">{t('fields.title')}</Typography>
            <Typography variant="bodySm" as="dd" className="font-medium">{contactData.title}</Typography>
          </div>
        </div>
      )}
      {contactData.companyName && (
        <div className="flex items-start gap-2">
          <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400" />
          <div>
            <Typography variant="caption" as="dt">{t('fields.company')}</Typography>
            <Typography variant="bodySm" as="dd" className="font-medium">{contactData.companyName}</Typography>
          </div>
        </div>
      )}
      <div className="border-t border-neutral-100 pt-3">
        <div className="flex items-start gap-2">
          <Tag className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400" />
          <div>
            <Typography variant="caption" as="dt">{t('source')}</Typography>
            <dd>
              <Badge variant="primary" size="sm">
                {(contactData as unknown as { source: string }).source.replace(/_/g, ' ')}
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
            {new Date(contactData.createdAt).toLocaleDateString()}
          </Typography>
        </div>
      </div>
      <div className="flex items-start gap-2">
        <RefreshCw className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400" />
        <div>
          <Typography variant="caption" as="dt">{t('updated')}</Typography>
          <Typography variant="bodySm" as="dd" className="font-medium">
            {new Date((contactData as unknown as { updatedAt: string }).updatedAt ?? contactData.createdAt).toLocaleDateString()}
          </Typography>
        </div>
      </div>
    </>
  );
}
