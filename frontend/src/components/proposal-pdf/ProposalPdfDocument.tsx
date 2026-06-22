import { Document, Page, View, Text, Svg, G } from '@react-pdf/renderer';
import { styles, colors } from './pdfStyles';
import PdfCoverSection from './PdfCoverSection';
import PdfTextSection from './PdfTextSection';
import PdfPricingSection from './PdfPricingSection';
import PdfSignatureSection from './PdfSignatureSection';
import PdfBlockRenderer, { type ContentBlock } from './blocks/PdfBlockRenderer';

interface Section {
  id: string;
  type: string;
  title: string;
  content: string;
  blocks?: ProposalBlock[];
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

interface ProposalBlock {
  id: string;
  type: string;
  content?: string;
  chartData?: Record<string, unknown>;
  tableData?: Record<string, unknown>;
  metrics?: Record<string, unknown>[];
  timelineItems?: Record<string, unknown>[];
  calloutVariant?: string;
  comparisonColumns?: Record<string, unknown>[];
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
  brandColor?: string;
}

function isPricingType(type: string): boolean {
  return type === 'pricing' || type === 'investment';
}

function padPage(n: number): string {
  return n.toString().padStart(2, '0');
}

/**
 * Confidential watermark rendered as Svg text layers.
 * Only shown on content pages (not the cover).
 */
function PdfWatermark() {
  const watermarkColor = colors.primary;
  const opacity = 0.04;
  return (
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
      <Svg viewBox="0 0 595 842" style={{ width: '100%', height: '100%' }}>
        <G style={{ fontSize: 60, fontWeight: 'bold' }}>
        <Text
          fill={watermarkColor}
          opacity={opacity}
          textAnchor="middle"
          x={150}
          y={210}
          transform="rotate(-45, 150, 210)"
        >
          CONFIDENTIAL
        </Text>
        <Text
          fill={watermarkColor}
          opacity={opacity}
          textAnchor="middle"
          x={300}
          y={420}
          transform="rotate(-45, 300, 420)"
        >
          CONFIDENTIAL
        </Text>
        <Text
          fill={watermarkColor}
          opacity={opacity}
          textAnchor="middle"
          x={450}
          y={630}
          transform="rotate(-45, 450, 630)"
        >
          CONFIDENTIAL
        </Text>
        </G>
      </Svg>
    </View>
  );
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
  brandColor,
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
        brandColor={brandColor}
      />

      <Page size="A4" style={styles.page}>
        {/* Confidential watermark on content pages */}
        <PdfWatermark />

        {sortedSections.map((section) => {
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
                  <View style={styles.sectionTitleUnderline} />
                  {section.blocks.map((block) => (
                    <PdfBlockRenderer key={block.id} block={block as ContentBlock} />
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
          <Text
            render={({ pageNumber, totalPages }) =>
              `${padPage(pageNumber)} / ${padPage(totalPages)}`
            }
          />
        </View>
      </Page>
    </Document>
  );
}
