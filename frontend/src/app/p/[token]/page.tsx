import { notFound } from 'next/navigation';
import ProposalViewer from './ProposalViewer';

export interface PublicProposalData {
  token: string;
  status: 'active' | 'expired' | 'revoked' | 'accepted' | 'rejected';
  title: string;
  workspaceName?: string;
  workspaceLogo?: string;
  contactName?: string;
  contactEmail?: string;
  preparedBy?: string;
  sections: Array<{
    id: string;
    type: 'cover' | 'text' | 'pricing' | 'terms' | 'signature';
    title: string;
    content: string;
    order: number;
  }>;
  pricing: {
    totalCents: number;
    mode?: string;
    lineItems?: Array<{
      description: string;
      quantity: number;
      unitPriceCents: number;
      totalCents: number;
    }>;
    taxCents?: number;
    discountCents?: number;
  };
  acceptedAt?: string;
  acceptedBy?: string;
  expiresAt?: string;
}

export default async function PublicProposalPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;

  const res = await fetch(`${apiUrl}/p/${token}`, {
    cache: 'no-store',
  });

  if (!res.ok) {
    if (res.status === 404) {
      notFound();
    }
    // For expired (410) or revoked (403) we still render with error state
    if (res.status === 410 || res.status === 403) {
      const errorData = await res.json().catch(() => ({}));
      const statusMap: Record<number, 'expired' | 'revoked'> = {
        410: 'expired',
        403: 'revoked',
      };
      const errorStatus = statusMap[res.status] ?? 'revoked';
      return (
        <ProposalViewer
          token={token}
          initialData={{ ...errorData, status: errorStatus } as PublicProposalData}
          fetchError={errorStatus}
        />
      );
    }
    notFound();
  }

  const data = (await res.json()) as PublicProposalData;

  return <ProposalViewer token={token} initialData={data} />;
}
