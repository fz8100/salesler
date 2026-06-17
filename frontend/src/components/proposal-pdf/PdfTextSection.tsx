import { View, Text } from '@react-pdf/renderer';
import { styles } from './pdfStyles';

interface PdfTextSectionProps {
  title: string;
  content: string;
}

/**
 * Stable key counter — avoids duplicate keys from match.index across
 * multiple parseInline calls within the same rendering pass.
 */
let _inlineId = 0;
function inlineKey() {
  return `i-${++_inlineId}`;
}
function resetInlineIds() {
  _inlineId = 0;
}

/**
 * Parses simple markdown (bold, italic, bullets, numbered lists, paragraphs)
 * into react-pdf Text/View elements using deterministic block-level keys.
 */
function parseMarkdownContent(content: string) {
  resetInlineIds();
  const lines = content.split('\n');
  const elements: React.ReactNode[] = [];
  let paragraphBuffer: string[] = [];
  let blockId = 0;

  const flushParagraph = () => {
    if (paragraphBuffer.length === 0) return;
    const text = paragraphBuffer.join(' ');
    elements.push(
      <Text key={`p-${++blockId}`} style={styles.paragraph}>
        {parseInline(text)}
      </Text>,
    );
    paragraphBuffer = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();

    if (trimmed === '') {
      flushParagraph();
      continue;
    }

    // Bullet items
    if (trimmed.startsWith('- ') || trimmed.startsWith('* ') || trimmed.startsWith('\u2022 ')) {
      flushParagraph();
      const bulletText = trimmed.replace(/^[-*\u2022]\s+/, '');
      elements.push(
        <View key={`bullet-${++blockId}`} style={styles.bulletItem}>
          <Text style={styles.bulletDot}>{'\u2022'}</Text>
          <Text style={styles.bulletText}>{parseInline(bulletText)}</Text>
        </View>,
      );
      continue;
    }

    // Numbered list items
    const numberedMatch = trimmed.match(/^\d+[.)]\s+(.*)/);
    if (numberedMatch) {
      flushParagraph();
      const num = trimmed.match(/^(\d+)/)?.[1] ?? '';
      elements.push(
        <View key={`num-${++blockId}`} style={styles.bulletItem}>
          <Text style={styles.bulletDot}>{num}.</Text>
          <Text style={styles.bulletText}>{parseInline(numberedMatch[1])}</Text>
        </View>,
      );
      continue;
    }

    paragraphBuffer.push(trimmed);
  }

  flushParagraph();
  return elements;
}

function parseInline(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const regex = /(\*\*.*?\*\*|\*.*?\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const segment = match[0];
    if (segment.startsWith('**') && segment.endsWith('**')) {
      nodes.push(
        <Text key={inlineKey()} style={styles.bold}>
          {segment.slice(2, -2)}
        </Text>,
      );
    } else if (segment.startsWith('*') && segment.endsWith('*')) {
      nodes.push(
        <Text key={inlineKey()} style={styles.italic}>
          {segment.slice(1, -1)}
        </Text>,
      );
    }
    lastIndex = match.index + segment.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes.length > 0 ? nodes : [text];
}

export default function PdfTextSection({ title, content }: PdfTextSectionProps) {
  return (
    <View style={styles.section} wrap>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.sectionTitleUnderline} />
      <View style={styles.sectionBody}>{parseMarkdownContent(content)}</View>
    </View>
  );
}
