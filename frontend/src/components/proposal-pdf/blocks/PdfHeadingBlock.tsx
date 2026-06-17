/* eslint-disable no-restricted-syntax */
import { View, Text } from '@react-pdf/renderer';
import { styles } from '../pdfStyles';

interface PdfHeadingBlockProps {
  content: string;
}

export default function PdfHeadingBlock({ content }: PdfHeadingBlockProps) {
  if (!content) return null;
  return (
    <View wrap>
      <Text style={styles.headingBlock}>{content}</Text>
    </View>
  );
}
