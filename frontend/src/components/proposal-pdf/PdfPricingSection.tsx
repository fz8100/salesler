/* eslint-disable no-restricted-syntax */
import { View, Text } from '@react-pdf/renderer';
import { styles, colors } from './pdfStyles';
import { COLORS } from '@/lib/designTokens';

interface LineItem {
  description: string;
  quantity: number;
  unitPriceCents: number;
  totalCents: number;
}

interface PdfPricingSectionProps {
  title: string;
  totalCents: number;
  mode?: string;
  lineItems?: LineItem[];
  taxCents?: number;
  discountCents?: number;
}

function formatCurrency(cents: number): string {
  if (cents === 0) return '-';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
  }).format(cents / 100);
}

export default function PdfPricingSection({
  title,
  totalCents,
  lineItems,
  taxCents,
  discountCents,
}: PdfPricingSectionProps) {
  const hasLineItems = lineItems && lineItems.length > 0;

  return (
    <View>
      <Text style={styles.sectionTitle}>{title}</Text>

      {hasLineItems && (
        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <Text style={[styles.colDesc, styles.tableHeaderText]}>Description</Text>
            <Text style={[styles.colQty, styles.tableHeaderText]}>Qty</Text>
            <Text style={[styles.colUnit, styles.tableHeaderText]}>Unit Price</Text>
            <Text style={[styles.colTotal, styles.tableHeaderText]}>Total</Text>
          </View>
          {lineItems!.map((item, i) => (
            <View key={i} style={styles.tableRow}>
              <Text style={styles.colDesc}>{item.description}</Text>
              <Text style={styles.colQty}>{String(item.quantity)}</Text>
              <Text style={styles.colUnit}>{formatCurrency(item.unitPriceCents)}</Text>
              <Text style={styles.colTotal}>{formatCurrency(item.totalCents)}</Text>
            </View>
          ))}
        </View>
      )}

      {discountCents && discountCents > 0 ? (
        <View style={styles.totalRow}>
          <Text style={[styles.totalLabel, { fontFamily: 'Helvetica' }]}>Discount</Text>
          <Text style={[styles.totalValue, { color: COLORS.success.DEFAULT }]}>
            -{formatCurrency(discountCents)}
          </Text>
        </View>
      ) : null}

      {taxCents && taxCents > 0 ? (
        <View style={styles.totalRow}>
          <Text style={[styles.totalLabel, { fontFamily: 'Helvetica' }]}>Tax</Text>
          <Text style={styles.totalValue}>{formatCurrency(taxCents)}</Text>
        </View>
      ) : null}

      <View style={styles.totalRow}>
        <Text style={styles.totalLabel}>Total</Text>
        <Text style={styles.totalValue}>{formatCurrency(totalCents)}</Text>
      </View>
    </View>
  );
}

