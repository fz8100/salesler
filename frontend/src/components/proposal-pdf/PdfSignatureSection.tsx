import { View, Text, Image } from '@react-pdf/renderer';
import { styles } from './pdfStyles';

interface SignatureData {
  name: string;
  email: string;
  jobTitle?: string;
  signatureBase64: string;
  signedAt: string;
}

interface PdfSignatureSectionProps {
  signatureData: SignatureData;
}

export default function PdfSignatureSection({ signatureData }: PdfSignatureSectionProps) {
  return (
    <View style={styles.signatureBlock}>
      <Text style={styles.sectionTitle}>Acceptance & Signature</Text>

      {signatureData.signatureBase64 && (
        <Image style={styles.signatureImage} src={signatureData.signatureBase64} />
      )}

      <Text style={[styles.signatureMeta, { fontFamily: 'Helvetica-Bold', fontSize: 10 }]}>
        {signatureData.name}
      </Text>
      {signatureData.jobTitle && (
        <Text style={styles.signatureMeta}>{signatureData.jobTitle}</Text>
      )}
      <Text style={styles.signatureMeta}>{signatureData.email}</Text>
      <Text style={styles.signatureMeta}>
        Signed: {new Date(signatureData.signedAt).toLocaleDateString('en-US', {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })}
      </Text>
    </View>
  );
}
