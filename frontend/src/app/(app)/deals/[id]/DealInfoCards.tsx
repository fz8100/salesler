'use client';

import { User, Building2, CalendarDays, Activity, Sparkles, Bot, Clock, Tag, FileText, Info } from 'lucide-react';
import { AppRouterInstance } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card, { CardHeader, CardTitle, CardContent } from '@/components/Card';
import Badge from '@/components/Badge';
import EmptyState from '@/components/EmptyState';
import DealMeetings from './DealMeetings';

interface Deal {
  contactName?: string;
  contactId?: string;
  companyName?: string;
  closeDate?: string;
  status: string;
  source?: string;
  sourceClassifierConfidence?: number;
  userArchived?: boolean;
  createdAt: string;
  updatedAt: string;
  tags: string[];
}

interface DealInfoCardsProps {
  dealId: string;
  deal: Deal;
  t: (key: string) => string;
  router: AppRouterInstance;
  onDraftFollowup: () => void;
}

export default function DealInfoCards({ dealId, deal, t, router, onDraftFollowup }: DealInfoCardsProps) {
  return (
    <div className="space-y-4">
      <Card padding="none" className="rounded-[24px]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Info className="h-4 w-4 text-neutral-400" />
            {t('info.title')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="space-y-3">
            {deal.contactName && (
              <div className="flex items-start gap-2 rounded-xl p-2 transition-all duration-200 hover:bg-neutral-50">
                <User className="mt-0.5 h-4 w-4 flex-shrink-0 text-neutral-400" />
                <div>
                  <dt><Typography variant="bodyXs" as="span" className="text-neutral-500">{t('info.contact')}</Typography></dt>
                  <dd>
                    {deal.contactId ? (
                      <button
                        onClick={() => router.push(`/contacts/${deal.contactId}`)}
                        className="text-primary-600 transition-all duration-200 hover:underline"
                      >
                        <Typography variant="bodySm" as="span" className="font-medium">{deal.contactName}</Typography>
                      </button>
                    ) : (
                      <Typography variant="bodySm" as="span" className="font-medium">{deal.contactName}</Typography>
                    )}
                  </dd>
                </div>
              </div>
            )}
            {deal.companyName && (
              <div className="flex items-start gap-2 rounded-xl p-2 transition-all duration-200 hover:bg-neutral-50">
                <Building2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-neutral-400" />
                <div>
                  <dt><Typography variant="bodyXs" as="span" className="text-neutral-500">{t('info.company')}</Typography></dt>
                  <dd><Typography variant="bodySm" as="span" className="font-medium">{deal.companyName}</Typography></dd>
                </div>
              </div>
            )}
            {deal.closeDate && (
              <div className="flex items-start gap-2 rounded-xl p-2 transition-all duration-200 hover:bg-neutral-50">
                <CalendarDays className="mt-0.5 h-4 w-4 flex-shrink-0 text-neutral-400" />
                <div>
                  <dt><Typography variant="bodyXs" as="span" className="text-neutral-500">{t('info.closeDate')}</Typography></dt>
                  <dd><Typography variant="bodySm" as="span" className="font-medium">{new Date(deal.closeDate).toLocaleDateString()}</Typography></dd>
                </div>
              </div>
            )}
            <div className="flex items-start gap-2 rounded-xl p-2 transition-all duration-200 hover:bg-neutral-50">
              <Activity className="mt-0.5 h-4 w-4 flex-shrink-0 text-neutral-400" />
              <div>
                <dt><Typography variant="bodyXs" as="span" className="text-neutral-500">{t('info.status')}</Typography></dt>
                <dd><Typography variant="bodySm" as="span" className="font-medium capitalize">{deal.status}</Typography></dd>
              </div>
            </div>
            <div className="flex items-start gap-2 rounded-xl p-2 transition-all duration-200 hover:bg-neutral-50">
              <Sparkles className="mt-0.5 h-4 w-4 flex-shrink-0 text-neutral-400" />
              <div>
                <dt><Typography variant="bodyXs" as="span" className="text-neutral-500">{t('info.source')}</Typography></dt>
                <dd>
                  <Typography variant="bodySm" as="span" className="font-medium capitalize">
                    {deal.source === 'auto_email' ? t('ai.sourceLabel') : (deal.source ?? '').replace(/_/g, ' ')}
                  </Typography>
                </dd>
              </div>
            </div>
            {deal.source === 'auto_email' && deal.sourceClassifierConfidence !== undefined && (
              <div className="flex items-start gap-2 rounded-xl p-2 transition-all duration-200 hover:bg-neutral-50">
                <Bot className="mt-0.5 h-4 w-4 flex-shrink-0 text-neutral-400" />
                <div>
                  <dt><Typography variant="bodyXs" as="span" className="text-neutral-500">{t('ai.confidenceLabel')}</Typography></dt>
                  <dd>
                    <Typography variant="bodySm" as="span" className="font-medium">
                      {Math.round(deal.sourceClassifierConfidence * 100)}%
                    </Typography>
                  </dd>
                </div>
              </div>
            )}
            {deal.userArchived && (
              <div className="rounded-xl bg-amber-50 px-3 py-2">
                <Badge variant="warning" size="md">
                  {t('ai.archivedNotDeal')}
                </Badge>
              </div>
            )}
            <div className="border-t border-neutral-100 pt-3">
              <div className="flex items-start gap-2 rounded-xl p-2 transition-all duration-200 hover:bg-neutral-50">
                <Clock className="mt-0.5 h-4 w-4 flex-shrink-0 text-neutral-400" />
                <div>
                  <dt><Typography variant="bodyXs" as="span" className="text-neutral-500">{t('info.created')}</Typography></dt>
                  <dd><Typography variant="bodySm" as="span" className="font-medium">{new Date(deal.createdAt).toLocaleDateString()}</Typography></dd>
                </div>
              </div>
            </div>
            <div className="flex items-start gap-2 rounded-xl p-2 transition-all duration-200 hover:bg-neutral-50">
              <Clock className="mt-0.5 h-4 w-4 flex-shrink-0 text-neutral-400" />
              <div>
                <dt><Typography variant="bodyXs" as="span" className="text-neutral-500">{t('info.updated')}</Typography></dt>
                <dd><Typography variant="bodySm" as="span" className="font-medium">{new Date(deal.updatedAt).toLocaleDateString()}</Typography></dd>
              </div>
            </div>
          </dl>
        </CardContent>
      </Card>

      <Card padding="none" className="rounded-[24px]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Tag className="h-4 w-4 text-neutral-400" />
            {t('tags')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {deal.tags.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {deal.tags.map((tag) => (
                <Badge key={tag} variant="default" size="md">
                  {tag}
                </Badge>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<Tag className="h-6 w-6" />}
              title={t('noTags')}
              className="py-6"
            />
          )}
        </CardContent>
      </Card>

      {/* Proposals placeholder */}
      <Card padding="none" className="rounded-[24px]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <FileText className="h-4 w-4 text-neutral-400" />
            {t('proposals.title')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <EmptyState
            icon={<FileText className="h-6 w-6" />}
            title={t('proposals.empty')}
            className="py-6"
          />
        </CardContent>
      </Card>

      {/* S17.04: Meetings linked to this deal */}
      <DealMeetings dealId={dealId} />

      {/* AI Assistant */}
      <Card padding="none" className="rounded-[24px]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Sparkles className="h-4 w-4 text-violet-500" />
            {t('ai.assistantTitle')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Button
            variant="secondary"
            size="sm"
            className="w-full border-2 transition-all duration-200"
            onClick={onDraftFollowup}
          >
            <Bot className="h-4 w-4" />
            {t('ai.draftFollowup')}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
