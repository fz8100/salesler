export type SearchEntityType = 'deal' | 'contact' | 'email' | 'proposal' | 'company';

export interface SearchResultItem {
  id: string;
  type: SearchEntityType;
  title: string;
  subtitle: string;
  url: string;
}

export interface SearchResultGroup {
  type: SearchEntityType;
  items: SearchResultItem[];
  totalHint: number;
}

export interface SearchResponse {
  query: string;
  groups: SearchResultGroup[];
}
