/* eslint-disable @typescript-eslint/no-explicit-any */
import { Document, Page, View, Text } from '@react-pdf/renderer';
import { styles } from './pdfStyles';
import PdfCoverSection from './PdfCoverSection';
import PdfTextSection from './PdfTextSection';
import PdfPricingSection from './PdfPricingSection';
import PdfSignatureSection from './PdfSignatureSection';
import PdfBlockRenderer from './blocks/PdfBlockRenderer';

interface Section {
  id: string;
  type: string;
  title: string;
  content: string;
  blocks?: Array<{
    id: string;
    type: string;
    content?: string;
    chartData?: any;
    tableData?: any;
    metrics?: any[];
    timelineItems?: any[];
    calloutVariant?: string;
    comparisonColumns?: any[];
  }>;
  order: number;
}

interface Pricing {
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
}

interface SignatureData {
  name: string;
  email: string;
  jobTitle?: string;
  signatureBase64: string;
  signedAt: string;
}

interface ProposalPdfDocumentProps {
  title: string;
  contactName?: string;
  contactEmail?: string;
  preparedBy?: string;
  workspaceName?: string;
  sections: Section[];
  pricing: Pricing;
  signatureData?: SignatureData;
}

function isPricingType(type: string): boolean {
  return type === 'pricing' || type === 'investment';
}

export default function ProposalPdfDocument({
  title,
  contactName,
  contactEmail,
  preparedBy,
  workspaceName,
  sections,
  pricing,
  signatureData,
}: ProposalPdfDocumentProps) {
  const sortedSections = [...sections].sort((a, b) => a.order - b.order);
  const date = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <Document title={title} author={workspaceName ?? 'Salesler'}>
      <PdfCoverSection
        title={title}
        contactName={contactName}
        contactEmail={contactEmail}
        preparedBy={preparedBy}
        workspaceName={workspaceName}
        date={date}
      />

      <Page size="A4" style={styles.page}>
        {sortedSections.map((section, index) => {
          // Pricing sections should stay intact (don't split mid-table)
          const isPricing = isPricingType(section.type);
          return (
            <View key={section.id} wrap={isPricing ? false : undefined}>
              {isPricing ? (
                <PdfPricingSection
                  title={section.title}
                  totalCents={pricing.totalCents}
                  mode={pricing.mode}
                  lineItems={pricing.lineItems}
                  taxCents={pricing.taxCents}
                  discountCents={pricing.discountCents}
                />
              ) : section.blocks && section.blocks.length > 0 ? (
                <View wrap>
                  <Text style={styles.sectionTitle}>{section.title}</Text>
                  {section.blocks.map((block: any) => (
                    <PdfBlockRenderer key={block.id} block={block} />
                  ))}
                </View>
              ) : (
                <PdfTextSection
                  title={section.title}
                  content={section.content}
                />
              )}
            </View>
          );
        })}

        {signatureData && (
          <View style={styles.signatureBlock} wrap={false}>
            <PdfSignatureSection signatureData={signatureData} />
          </View>
        )}

        <View style={styles.footer} fixed>
          <Text>{title}</Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}
