'use client';

import Typography from '@/components/Typography';
import Card from '@/components/Card';
import { cn } from '@/lib/cn';
import { formatCurrency } from './proposalEditor.helpers';
import type { ProposalSection, ProposalDetail } from './proposalEditor.types';

function isPricingType(type: string): boolean {
  return type === 'pricing' || type === 'investment';
}

interface ProposalSectionEditorProps {
  section: ProposalSection;
  isActive: boolean;
  isReadOnly: boolean;
  pricing?: ProposalDetail['pricing'];
  onContentChange: (sectionId: string, content: string) => void;
  onSelect: (sectionId: string) => void;
}

export default function ProposalSectionEditor({
  section,
  isActive,
  isReadOnly,
  pricing,
  onContentChange,
  onSelect,
}: ProposalSectionEditorProps) {
  return (
    <Card
      className={cn(
        'overflow-hidden rounded-xl transition-shadow',
        isActive ? 'ring-2 ring-primary-500/30' : '',
      )}
      onClick={() => onSelect(section.id)}
    >
      <div className="rounded-t-xl border-b border-neutral-100 bg-neutral-50 px-4 py-2">
        <Typography variant="label" className="text-neutral-600 capitalize">
          {section.title}
        </Typography>
      </div>
      {isPricingType(section.type) && pricing ? (
        <div className="p-4">
          <Typography variant="bodySm" className="mb-2 font-medium text-neutral-700">
            {formatCurrency(pricing.totalCents)}
          </Typography>
          {pricing.lineItems && pricing.lineItems.length > 0 && (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-neutral-100 text-left">
                  <th className="pb-2 font-medium text-neutral-500">Description</th>
                  <th className="pb-2 font-medium text-neutral-500">Qty</th>
                  <th className="pb-2 font-medium text-neutral-500">Unit</th>
                  <th className="pb-2 font-medium text-neutral-500">Total</th>
                </tr>
              </thead>
              <tbody>
                {pricing.lineItems.map((item, i) => (
                  <tr key={i} className="border-b border-neutral-50">
                    <td className="py-1.5 text-neutral-700">{item.description}</td>
                    <td className="py-1.5 text-neutral-600">{item.quantity}</td>
                    <td className="py-1.5 text-neutral-600">{formatCurrency(item.unitPriceCents)}</td>
                    <td className="py-1.5 font-medium text-neutral-700">{formatCurrency(item.totalCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <Typography variant="bodyXs" className="mt-3 text-neutral-400">
            Pricing is set during proposal creation.
          </Typography>
        </div>
      ) : (
        <textarea
          rows={8}
          className="w-full resize-none bg-white px-4 py-3 text-sm text-neutral-800 placeholder-neutral-400 focus:outline-none"
          value={section.content}
          onChange={(e) => !isReadOnly && onContentChange(section.id, e.target.value)}
          readOnly={isReadOnly}
          onFocus={() => onSelect(section.id)}
        />
      )}
    </Card>
  );
}
