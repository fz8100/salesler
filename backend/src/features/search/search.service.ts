import { dealRepository } from '@/features/deals/deal.repository';
import { contactRepository } from '@/features/contacts/contact.repository';
import { companyRepository } from '@/features/contacts/company.repository';
import { emailRepository } from '@/features/email/email.repository';
import { proposalRepository } from '@/features/proposals/proposal.repository';
import type { AuthContext } from '@/features/auth/auth.types';
import type { DealRecord } from '@/features/deals/deal.types';
import type { ContactRecord, CompanyRecord } from '@/features/contacts/contact.types';
import type { EmailRecord } from '@/features/email/email.types';
import type { ProposalRecord } from '@/features/proposals/proposal.types';
import type {
  SearchEntityType,
  SearchResultItem,
  SearchResultGroup,
  SearchResponse,
} from './search.types';

type Fetcher = () => Promise<SearchResultGroup>;

function mapDeal(deal: DealRecord): SearchResultItem {
  const parts = [deal.companyName, deal.stageName].filter(Boolean);
  return {
    id: deal.dealId,
    type: 'deal',
    title: deal.name,
    subtitle: parts.join(' \u2013 ') || '',
    url: `/deals/${deal.dealId}`,
  };
}

function mapContact(contact: ContactRecord): SearchResultItem {
  const parts = [contact.email, contact.companyName].filter(Boolean);
  return {
    id: contact.contactId,
    type: 'contact',
    title: contact.displayName,
    subtitle: parts.join(' \u2013 ') || '',
    url: `/contacts/${contact.contactId}`,
  };
}

function mapEmail(email: EmailRecord): SearchResultItem {
  return {
    id: email.emailId,
    type: 'email',
    title: email.subject || '(no subject)',
    subtitle: email.fromName || email.from,
    url: `/inbox/${email.threadId}`,
  };
}

function mapProposal(proposal: ProposalRecord): SearchResultItem {
  const parts = [proposal.contactName, proposal.status].filter(Boolean);
  return {
    id: proposal.proposalId,
    type: 'proposal',
    title: proposal.title,
    subtitle: parts.join(' \u2013 ') || '',
    url: `/proposals/${proposal.proposalId}`,
  };
}

function mapCompany(company: CompanyRecord): SearchResultItem {
  return {
    id: company.companyId,
    type: 'company',
    title: company.name,
    subtitle: company.domain || '',
    url: `/contacts/companies/${company.companyId}`,
  };
}

function buildGroup<T>(
  type: SearchEntityType,
  items: T[],
  limit: number,
  mapper: (item: T) => SearchResultItem,
): SearchResultGroup {
  // totalHint is the raw count; frontend compares totalHint > items.length to show "See all"
  return {
    type,
    items: items.slice(0, limit).map(mapper),
    totalHint: items.length,
  };
}

function buildFetcher(
  type: SearchEntityType,
  wsId: string,
  q: string,
  limit: number,
): Fetcher {
  // Fetch one extra to detect whether more results exist beyond the displayed set
  const fetchLimit = limit + 1;
  const lowQ = q.toLowerCase();

  switch (type) {
    case 'deal':
      return async () => {
        const { items } = await dealRepository.list(wsId, { search: lowQ, limit: fetchLimit });
        return buildGroup('deal', items.filter((d) => !d.deletedAt && !d.userArchived), limit, mapDeal);
      };
    case 'contact':
      return async () => {
        const { items } = await contactRepository.list(wsId, { search: lowQ, limit: fetchLimit });
        return buildGroup('contact', items.filter((c) => !c.deletedAt), limit, mapContact);
      };
    case 'email':
      return async () => {
        const { items } = await emailRepository.list(wsId, { search: lowQ, limit: fetchLimit });
        return buildGroup('email', items, limit, mapEmail);
      };
    case 'proposal':
      return async () => {
        const { items } = await proposalRepository.list(wsId, { search: lowQ, limit: fetchLimit });
        return buildGroup('proposal', items.filter((p) => p.status !== 'generating'), limit, mapProposal);
      };
    case 'company':
      return async () => {
        const { items } = await companyRepository.list(wsId, { search: lowQ, limit: fetchLimit });
        return buildGroup('company', items.filter((c) => !c.deletedAt), limit, mapCompany);
      };
  }
}

export const searchService = {
  async search(
    ctx: AuthContext,
    opts: { q: string; types: SearchEntityType[]; limit: number },
  ): Promise<SearchResponse> {
    const fetchers = opts.types.map((type) =>
      buildFetcher(type, ctx.workspaceId, opts.q, opts.limit),
    );

    const settled = await Promise.allSettled(fetchers.map((fn) => fn()));

    const groups: SearchResultGroup[] = [];
    for (const result of settled) {
      if (result.status === 'fulfilled' && result.value.items.length > 0) {
        groups.push(result.value);
      }
    }

    return { query: opts.q, groups };
  },
};
