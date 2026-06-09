import type { WizardState, PricingLineItem } from './newProposal.types';

export function formatUSD(cents: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
  }).format(cents / 100);
}

export function parseDollars(value: string): number {
  const num = parseFloat(value.replace(/[^0-9.]/g, ''));
  return isNaN(num) ? 0 : Math.round(num * 100);
}

export function calcLineTotal(qty: number, unitCents: number): number {
  return Math.round(qty * unitCents);
}

export function calcTotalCents(state: WizardState): number {
  if (state.pricingMode === 'itemized') {
    return state.lineItems.reduce((sum, item) => sum + item.totalCents, 0);
  }
  if (state.pricingMode === 'fixed') {
    return state.fixedPriceCents;
  }
  if (state.pricingMode === 'hourly') {
    return Math.round(state.hourlyRateCents * state.estimatedHours);
  }
  return 0;
}
