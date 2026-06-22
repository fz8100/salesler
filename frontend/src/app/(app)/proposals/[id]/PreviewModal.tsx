'use client';

import DOMPurify from 'dompurify';
import { X } from 'lucide-react';
import Typography from '@/components/Typography';
import Card from '@/components/Card';
import { formatCurrency, renderMarkdown } from './proposalEditor.helpers';
import type { ProposalSection, ProposalDetail } from './proposalEditor.types';

interface PreviewModalProps {
  proposal: ProposalDetail;
  sections: ProposalSection[];
  onClose: () => void;
}

export default function PreviewModal({ proposal, sections, onClose }: PreviewModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 pt-10"
      onClick={onClose}
    >
      <Card
        className="animate-scale-in w-full max-w-3xl rounded-xl p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-6 flex items-center justify-between">
          <Typography variant="h2">{proposal.title}</Typography>
          <button
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg transition-all duration-200 hover:bg-neutral-100 active:scale-95"
          >
            <X className="h-5 w-5 text-neutral-500" />
          </button>
        </div>
        <div className="space-y-6">
          {[...sections].sort((a, b) => a.order - b.order).map((section) => (
            <div key={section.id}>
              <Typography variant="h4" className="mb-3 text-neutral-700">
                {section.title}
              </Typography>
              {(section.type === 'pricing' || section.type === 'investment') ? (
                <div className="rounded-xl border-2 border-neutral-200 p-4">
                  <Typography variant="bodySm" className="font-medium">
                    {formatCurrency(proposal.pricing.totalCents)}
                  </Typography>
                  {proposal.pricing.lineItems && proposal.pricing.lineItems.length > 0 && (
                    <table className="mt-3 w-full text-sm">
                      <thead>
                        <tr className="border-b border-neutral-100 text-left">
                          <th className="pb-2 font-medium text-neutral-600">Description</th>
                          <th className="pb-2 font-medium text-neutral-600">Qty</th>
                          <th className="pb-2 font-medium text-neutral-600">Price</th>
                          <th className="pb-2 font-medium text-neutral-600">Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {proposal.pricing.lineItems.map((item, i) => (
                          <tr key={i} className="border-b border-neutral-50">
                            <td className="py-1.5">{item.description}</td>
                            <td className="py-1.5">{item.quantity}</td>
                            <td className="py-1.5">{formatCurrency(item.unitPriceCents)}</td>
                            <td className="py-1.5">{formatCurrency(item.totalCents)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              ) : (
                <div
                  className="prose prose-sm max-w-none text-neutral-700"
                  dangerouslySetInnerHTML={{
                    __html: DOMPurify.sanitize(`<p>${renderMarkdown(section.content)}</p>`),
                  }}
                />
              )}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
