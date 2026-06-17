export interface ContactRecord {
  contactId: string;
  workspaceId: string;
  type: 'person';
  email: string;
  firstName: string;
  lastName: string;
  displayName: string;
  title?: string;
  phone?: string;
  companyId?: string;
  companyName?: string;
  tags: string[];
  notes?: string;
  source: 'auto_email' | 'manual' | 'imported' | 'chrome_extension' | 'auto_dm' | 'slack_command' | 'auto_slack';
  emailDomain?: string; // extracted from email for company auto-linking
  _search: string; // lowercased concat of name, email, phone, companyName
  lastActivityAt?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface CompanyRecord {
  companyId: string;
  workspaceId: string;
  name: string;
  domain?: string;
  website?: string;
  industry?: string;
  tags: string[];
  notes?: string;
  source: 'auto_email' | 'manual' | 'imported' | 'chrome_extension' | 'auto_dm' | 'slack_command' | 'auto_slack';
  _search: string;
  peopleCount: number;
  dealsCount: number;
  lastActivityAt?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}
