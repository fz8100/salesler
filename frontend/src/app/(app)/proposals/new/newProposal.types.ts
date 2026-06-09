export type Step = 1 | 2 | 3;

export interface PricingLineItem {
  id: string;
  description: string;
  quantity: number;
  unitPriceCents: number;
  totalCents: number;
}

export interface WizardState {
  // Step 1
  title: string;
  template: 'service' | 'project' | 'retainer' | '';
  contactId: string;
  contactName: string;
  contactEmail: string;
  dealId: string;
  dealName: string;
  // Step 2
  brief: string;
  tone: 'professional' | 'friendly' | 'direct' | 'detailed';
  pricingMode: 'itemized' | 'fixed' | 'hourly';
  lineItems: PricingLineItem[];
  fixedPriceCents: number;
  hourlyRateCents: number;
  estimatedHours: number;
  // Step 3
  proposalId: string;
  generationStatus: 'idle' | 'generating' | 'done' | 'error';
  generationStep: string;
  generationError: string;
  generationPercent: number;
}

export interface ContactResult {
  contactId: string;
  name: string;
  email: string;
}
