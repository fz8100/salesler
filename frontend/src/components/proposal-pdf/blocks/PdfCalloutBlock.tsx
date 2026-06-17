/* eslint-disable no-restricted-syntax */
import { View, Text } from '@react-pdf/renderer';
import { styles, colors } from '../pdfStyles';
import { BLOCK_COLORS } from '../../proposal-blocks/blockStyles';

type CalloutVariant = 'info' | 'success' | 'warning' | 'highlight';

interface PdfCalloutBlockProps {
  content: string;
  calloutVariant?: CalloutVariant;
}

const variantIcons: Record<string, string> = {
  info: '\u2139\uFE0F',
  success: '\u2714\uFE0F',
  warning: '\u26A0\uFE0F',
  highlight: '\uD83D\uDCA1',
};

export default function PdfCalloutBlock({ content, calloutVariant }: PdfCalloutBlockProps) {
  if (!content) return null;

  const variant: CalloutVariant = calloutVariant ?? 'info';
  const palette = BLOCK_COLORS.callout[variant] ?? BLOCK_COLORS.callout.info;
  const icon = variantIcons[variant] ?? variantIcons.info;

  return (
    <View style={styles.blockWrapper} wrap>
      <View
        style={[
          styles.calloutBox,
          {
            backgroundColor: palette.bg,
            borderLeftColor: palette.border,
          },
        ]}
      >
        <Text style={[styles.calloutContent, { color: palette.text }]}>
          <Text>{icon} </Text>
          {content}
        </Text>
      </View>
    </View>
  );
}
