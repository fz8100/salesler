import { Page, View, Text } from '@react-pdf/renderer';
import { styles } from './pdfStyles';

interface PdfCoverSectionProps {
  title: string;
  contactName?: string;
  contactEmail?: string;
  preparedBy?: string;
  workspaceName?: string;
  date: string;
}

export default function PdfCoverSection({
  title,
  contactName,
  contactEmail,
  preparedBy,
  workspaceName,
  date,
}: PdfCoverSectionProps) {
  return (
    <Page size="A4" style={styles.coverPage}>
      <Text style={styles.coverTitle}>{title}</Text>

      <View style={styles.coverDivider} />

      {contactName && (
        <Text style={styles.coverMeta}>
          Prepared for: {contactName}
          {contactEmail ? ` (${contactEmail})` : ''}
        </Text>
      )}
      {preparedBy && (
        <Text style={styles.coverMeta}>Prepared by: {preparedBy}</Text>
      )}
      {workspaceName && (
        <Text style={styles.coverMeta}>{workspaceName}</Text>
      )}
      <Text style={styles.coverMeta}>{date}</Text>

      <View style={styles.footer}>
        <Text>Confidential</Text>
        <Text>Generated with Salesler</Text>
      </View>
    </Page>
  );
}
