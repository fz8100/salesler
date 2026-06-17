/* eslint-disable no-restricted-syntax */
import { View, Text } from '@react-pdf/renderer';
import { styles, colors } from '../pdfStyles';

interface ComparisonColumn {
  heading: string;
  items: string[];
}

interface PdfComparisonBlockProps {
  comparisonColumns: ComparisonColumn[];
}

export default function PdfComparisonBlock({ comparisonColumns }: PdfComparisonBlockProps) {
  if (!comparisonColumns || comparisonColumns.length === 0) return null;

  return (
    <View style={styles.blockWrapper} wrap>
      <View style={styles.comparisonContainer}>
        {comparisonColumns.map((col, ci) => (
          <View key={`col-${ci}`} style={styles.comparisonColumn}>
            <Text style={styles.comparisonHeading}>{col.heading}</Text>
            {(col.items || []).map((item, ii) => (
              <Text key={`item-${ci}-${ii}`} style={styles.comparisonItem}>
                {'\u2022'} {item}
              </Text>
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}
